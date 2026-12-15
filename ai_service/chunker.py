import re
from typing import List, Dict, Any, Optional


class DocumentChunker:
    """
    Structure-aware Parent-Child Document Chunker:
    - Preserves page numbers, slide numbers, sheet names, section headings,
      paragraph numbers, line ranges, and character offsets.
    - Groups child chunks under parent sections so retrieval can recover
      surrounding context without fabricating location metadata.
    """

    def __init__(self, chunk_size: int = 420, overlap: int = 60):
        self.chunk_size = chunk_size
        self.overlap = overlap

    def clean_text(self, text: str) -> str:
        if not text:
            return ""
        text = text.replace("\r\n", "\n").replace("\r", "\n").replace("\t", " ")
        text = re.sub(r'\n{3,}', '\n\n', text)
        text = re.sub(r'[ ]{2,}', ' ', text)
        return text.strip()

    def split_into_sentences(self, text: str) -> List[str]:
        raw_sentences = re.split(r'(?<=[.!?])\s+', text)
        return [s.strip() for s in raw_sentences if s.strip()]

    @staticmethod
    def _detect_heading(para: str) -> Optional[str]:
        first_line = para.split("\n", 1)[0].strip()
        if not first_line or len(first_line) > 90:
            return None
        if first_line.startswith("#"):
            return first_line.lstrip("#").strip()
        if re.match(r'^(?:\d+\.|\d+\.\d+|[A-Z]\.)\s+[A-Z]', first_line):
            return first_line
        if len(first_line.split()) <= 7 and first_line.istitle() and not first_line.endswith("."):
            return first_line
        return None

    def chunk_document(
        self,
        text: str,
        doc_id: int,
        title: str,
        total_pages: int = 1,
        doc_format: str = "PDF"
    ) -> List[Dict[str, Any]]:
        cleaned = self.clean_text(text)
        if not cleaned:
            return []

        page_marker_re = re.compile(r'(?:---\s*Page\s*(\d+)\s*---|(?:Page|Slide)\s+(\d+)\s*:)', re.IGNORECASE)
        has_page_markers = bool(page_marker_re.search(cleaned))
        paragraphs = [p.strip() for p in cleaned.split("\n\n") if p.strip()]
        if not paragraphs:
            paragraphs = [cleaned]

        chunks: List[Dict[str, Any]] = []
        current_chunk = ""
        current_page = 1
        current_heading = ""
        current_sheet = ""
        current_para_num = 1
        current_line_start = 1
        current_char_start = 0

        running_char_idx = 0
        page_line_num = 1
        page_para_num = 0
        total_len = len(cleaned)

        def flush_chunk(end_char: int, end_line: int, para_num: int):
            nonlocal current_chunk
            chunk_text = current_chunk.strip()
            if not chunk_text:
                current_chunk = ""
                return

            if not has_page_markers and total_pages > 1:
                ratio = current_char_start / max(1, total_len)
                resolved_page = min(total_pages, max(1, int(ratio * total_pages) + 1))
            else:
                resolved_page = current_page

            parent_id = f"doc_{doc_id}_p{resolved_page}_{current_heading or 'main'}"
            chunks.append({
                "chunk_index": len(chunks),
                "chunk_text": chunk_text,
                "page_num": resolved_page,
                "paragraph_num": para_num,
                "section_heading": current_heading,
                "sheet_name": current_sheet,
                "line_start": current_line_start,
                "line_end": max(current_line_start, end_line),
                "char_start": current_char_start,
                "char_end": max(current_char_start, end_char),
                "parent_id": parent_id,
                "parent_text": chunk_text,
            })
            current_chunk = ""

        for idx, para in enumerate(paragraphs, start=1):
            page_match = page_marker_re.match(para)
            if page_match:
                if current_chunk.strip():
                    flush_chunk(running_char_idx, max(current_line_start, page_line_num - 1), current_para_num)
                try:
                    new_page = int(page_match.group(1) or page_match.group(2))
                    current_page = new_page
                    page_line_num = 1
                    page_para_num = 0
                except Exception:
                    pass
                # Strip marker line itself so line 1 starts on the actual page content
                para_body = para[page_match.end():].lstrip("\n ").strip()
                if not para_body:
                    running_char_idx += len(para) + 2
                    continue
                para = para_body

            page_para_num += 1
            sheet_match = re.search(r'Sheet\s+([^\n:]+)\s*:', para, re.IGNORECASE)
            if sheet_match:
                current_sheet = sheet_match.group(1).strip()

            heading = self._detect_heading(para)
            if heading:
                current_heading = heading

            para_lines = para.count("\n") + 1
            sentences = self.split_into_sentences(para) or [para]
            sent_line_cursor = page_line_num

            for s in sentences:
                s_lines = s.count("\n") + 1
                if not current_chunk:
                    current_chunk = s
                    current_para_num = page_para_num
                    current_line_start = sent_line_cursor
                    current_char_start = running_char_idx
                elif len(current_chunk) + len(s) + 1 <= self.chunk_size:
                    current_chunk += " " + s
                else:
                    flush_chunk(running_char_idx, max(current_line_start, sent_line_cursor - 1), current_para_num)
                    overlap_tail = ""
                    if self.overlap > 0 and chunks:
                        prev_words = chunks[-1]["chunk_text"].split()
                        overlap_tail = " ".join(prev_words[-8:])
                    current_chunk = f"{overlap_tail} {s}".strip() if overlap_tail else s
                    current_para_num = page_para_num
                    current_line_start = sent_line_cursor
                    current_char_start = running_char_idx
                sent_line_cursor += max(0, s_lines - 1)

            running_char_idx += len(para) + 2
            page_line_num += para_lines + 1

        if current_chunk.strip():
            flush_chunk(total_len, max(current_line_start, page_line_num - 1), current_para_num)

        # Populate parent_text by combining sibling chunks in the same parent section (capped for prompt budget)
        parent_groups: Dict[str, List[str]] = {}
        for c in chunks:
            pid = c["parent_id"]
            parent_groups.setdefault(pid, []).append(c["chunk_text"])

        for c in chunks:
            joined = " ".join(parent_groups.get(c["parent_id"], [c["chunk_text"]]))
            c["parent_text"] = joined[:1400]

        return chunks
