import os
import re
import sqlite3
import hashlib
import numpy as np
from typing import List, Dict, Any, Optional

class VectorStore:
    """
    Persistent SQLite Vector Database with strict user-specific document isolation,
    embedding deduplication, and fast vectorized cosine similarity retrieval.
    """

    def __init__(self, db_path: Optional[str] = None):
        if db_path is None:
            base_dir = os.path.dirname(os.path.abspath(__file__))
            storage_dir = os.path.join(base_dir, "storage")
            os.makedirs(storage_dir, exist_ok=True)
            db_path = os.path.join(storage_dir, "vector_store.db")
        else:
            dir_name = os.path.dirname(os.path.abspath(db_path))
            if dir_name:
                os.makedirs(dir_name, exist_ok=True)
        
        self.db_path = db_path
        self._init_db()

    def _get_connection(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, timeout=30.0)
        conn.execute("PRAGMA journal_mode = WAL;")
        conn.execute("PRAGMA synchronous = NORMAL;")
        return conn

    def _init_db(self):
        with self._get_connection() as conn:
            cursor = conn.cursor()
            # 1. Document chunks table
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS document_chunks (
                    chunk_id TEXT PRIMARY KEY,
                    user_id INTEGER NOT NULL,
                    doc_id INTEGER NOT NULL,
                    doc_title TEXT NOT NULL,
                    doc_format TEXT NOT NULL,
                    page_num INTEGER NOT NULL DEFAULT 1,
                    chunk_index INTEGER NOT NULL,
                    chunk_text TEXT NOT NULL,
                    embedding BLOB NOT NULL,
                    content_hash TEXT NOT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                );
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_chunks_user ON document_chunks(user_id);")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_chunks_doc ON document_chunks(doc_id);")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_chunks_user_doc ON document_chunks(user_id, doc_id);")

            # Safe schema migration for rich source-location & parent-child metadata
            cursor.execute("PRAGMA table_info(document_chunks)")
            existing_cols = {row[1] for row in cursor.fetchall()}
            migrations = [
                ("paragraph_num", "INTEGER NOT NULL DEFAULT 1"),
                ("section_heading", "TEXT NOT NULL DEFAULT ''"),
                ("sheet_name", "TEXT NOT NULL DEFAULT ''"),
                ("line_start", "INTEGER NOT NULL DEFAULT 1"),
                ("line_end", "INTEGER NOT NULL DEFAULT 1"),
                ("char_start", "INTEGER NOT NULL DEFAULT 0"),
                ("char_end", "INTEGER NOT NULL DEFAULT 0"),
                ("parent_id", "TEXT NOT NULL DEFAULT ''"),
                ("parent_text", "TEXT NOT NULL DEFAULT ''"),
            ]
            for col_name, col_def in migrations:
                if col_name not in existing_cols:
                    cursor.execute(f"ALTER TABLE document_chunks ADD COLUMN {col_name} {col_def};")

            # 2. Document index registry (for instant deduplication)
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS indexed_documents (
                    doc_id INTEGER PRIMARY KEY,
                    user_id INTEGER NOT NULL,
                    doc_title TEXT NOT NULL,
                    content_hash TEXT NOT NULL,
                    chunk_count INTEGER NOT NULL,
                    indexed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                );
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_indexed_user ON indexed_documents(user_id);")
            conn.commit()

    @staticmethod
    def compute_content_hash(text: str) -> str:
        """Computes SHA-256 hash for document content to track changes."""
        return hashlib.sha256(text.encode("utf-8")).hexdigest()

    def is_document_indexed(self, doc_id: int, content_hash: str) -> bool:
        """
        Deduplication check:
        Returns True if the document with this exact content hash has already
        been indexed and its chunks are stored, avoiding redundant embedding generation.
        """
        with self._get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute(
                "SELECT chunk_count FROM indexed_documents WHERE doc_id = ? AND content_hash = ?",
                (doc_id, content_hash)
            )
            row = cursor.fetchone()
            if not row or row[0] <= 0:
                return False
            
            # Verify actual chunks exist in chunk table
            cursor.execute("SELECT COUNT(*) FROM document_chunks WHERE doc_id = ?", (doc_id,))
            count = cursor.fetchone()[0]
            return count == row[0]

    def save_document_chunks(
        self,
        user_id: int,
        doc_id: int,
        doc_title: str,
        doc_format: str,
        content_hash: str,
        chunks: List[Dict[str, Any]],
        embeddings: np.ndarray
    ) -> int:
        """
        Stores chunks and their embedding vectors in the vector store.
        Replaces any outdated chunks for the given doc_id.
        """
        if len(chunks) != len(embeddings):
            raise ValueError(f"Chunk count ({len(chunks)}) does not match embeddings count ({len(embeddings)})")

        with self._get_connection() as conn:
            cursor = conn.cursor()
            # Clean up prior chunks if updating existing document
            cursor.execute("DELETE FROM document_chunks WHERE doc_id = ?", (doc_id,))
            cursor.execute("DELETE FROM indexed_documents WHERE doc_id = ?", (doc_id,))

            rows_to_insert = []
            for i, chunk in enumerate(chunks):
                chunk_id = f"doc_{doc_id}_chunk_{i}"
                vec_blob = embeddings[i].astype(np.float32).tobytes()
                rows_to_insert.append((
                    chunk_id,
                    user_id,
                    doc_id,
                    doc_title,
                    doc_format,
                    chunk.get("page_num", 1),
                    chunk.get("chunk_index", i),
                    chunk.get("chunk_text", ""),
                    vec_blob,
                    content_hash,
                    chunk.get("paragraph_num", 1),
                    chunk.get("section_heading", ""),
                    chunk.get("sheet_name", ""),
                    chunk.get("line_start", 1),
                    chunk.get("line_end", 1),
                    chunk.get("char_start", 0),
                    chunk.get("char_end", 0),
                    chunk.get("parent_id", ""),
                    chunk.get("parent_text", chunk.get("chunk_text", ""))
                ))

            cursor.executemany("""
                INSERT INTO document_chunks (
                    chunk_id, user_id, doc_id, doc_title, doc_format,
                    page_num, chunk_index, chunk_text, embedding, content_hash,
                    paragraph_num, section_heading, sheet_name,
                    line_start, line_end, char_start, char_end,
                    parent_id, parent_text
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, rows_to_insert)

            # Record in registry
            cursor.execute("""
                INSERT INTO indexed_documents (doc_id, user_id, doc_title, content_hash, chunk_count)
                VALUES (?, ?, ?, ?, ?)
            """, (doc_id, user_id, doc_title, content_hash, len(chunks)))

            conn.commit()
            return len(rows_to_insert)

    def retrieve_top_k(
        self,
        user_id: int,
        query_embedding: np.ndarray,
        top_k: int = 4,
        min_similarity: float = 0.03,
        filter_doc_ids: Optional[List[int]] = None,
        query_text: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """
        Retrieves the most semantically relevant chunks for a user.
        CRITICAL: Strictly enforces user_id isolation (never queries other users' chunks).
        Applies Hybrid scoring (dense cosine similarity + sparse lexical keyword boost).
        """
        with self._get_connection() as conn:
            cursor = conn.cursor()
            
            if filter_doc_ids:
                placeholders = ",".join("?" for _ in filter_doc_ids)
                query = f"""
                    SELECT chunk_id, doc_id, doc_title, doc_format, page_num, chunk_index, chunk_text, embedding,
                           paragraph_num, section_heading, sheet_name, line_start, line_end, char_start, char_end, parent_id, parent_text
                    FROM document_chunks
                    WHERE user_id = ? AND doc_id IN ({placeholders})
                """
                cursor.execute(query, [user_id] + filter_doc_ids)
            else:
                query = """
                    SELECT chunk_id, doc_id, doc_title, doc_format, page_num, chunk_index, chunk_text, embedding,
                           paragraph_num, section_heading, sheet_name, line_start, line_end, char_start, char_end, parent_id, parent_text
                    FROM document_chunks
                    WHERE user_id = ?
                """
                cursor.execute(query, (user_id,))

            rows = cursor.fetchall()
            if not rows:
                return []

            # Prepare vectors and metadata
            q_vec = query_embedding.astype(np.float32).flatten()
            q_norm = np.linalg.norm(q_vec)
            if q_norm < 1e-8:
                return []

            chunk_metas = []
            vectors = []
            for row in rows:
                (
                    chunk_id, doc_id, doc_title, doc_format, page_num, chunk_idx, chunk_text, blob,
                    paragraph_num, section_heading, sheet_name, line_start, line_end, char_start, char_end, parent_id, parent_text
                ) = row
                vec = np.frombuffer(blob, dtype=np.float32)
                vectors.append(vec)
                chunk_metas.append({
                    "chunk_id": chunk_id,
                    "doc_id": doc_id,
                    "title": doc_title,
                    "format": doc_format,
                    "page": page_num,
                    "chunk_index": chunk_idx,
                    "text": chunk_text,
                    "paragraph_num": paragraph_num,
                    "section_heading": section_heading,
                    "sheet_name": sheet_name,
                    "line_start": line_start,
                    "line_end": line_end,
                    "char_start": char_start,
                    "char_end": char_end,
                    "parent_id": parent_id,
                    "parent_text": parent_text or chunk_text,
                })

            mat = np.vstack(vectors)
            # Vectorized Cosine Similarity
            dot_products = np.dot(mat, q_vec)
            mat_norms = np.linalg.norm(mat, axis=1)
            denoms = mat_norms * q_norm
            denoms[denoms < 1e-8] = 1e-8
            similarities = dot_products / denoms

            # Hybrid Lexical BM25 + Exact Phrase + Query Expansion Boost
            if query_text:
                q_clean = query_text.lower().replace("_", " ").replace("-", " ").strip()
                q_tokens_ordered = re.findall(r'[a-zA-Z0-9]{2,}', q_clean)
                stop_words = {"what", "when", "where", "which", "about", "show", "tell", "does", "have", "this", "that", "file", "document", "who", "how", "with", "are", "the", "find", "search", "give", "can", "for", "from", "into"}
                key_q_tokens = [w for w in q_tokens_ordered if w not in stop_words]
                if not key_q_tokens:
                    key_q_tokens = q_tokens_ordered
                # Simple morphological stem expansion
                expanded_tokens = set(key_q_tokens)
                for w in key_q_tokens:
                    if len(w) > 5 and w.endswith(("ing", "ies", "ied")):
                        expanded_tokens.add(w[:-3])
                    elif len(w) > 4 and w.endswith(("ed", "es", "ly")):
                        expanded_tokens.add(w[:-2])
                    elif len(w) > 4 and w.endswith("s"):
                        expanded_tokens.add(w[:-1])

                # Identify exact alphanumeric/numeric tokens (IDs, dates, amounts, percentages)
                exact_id_tokens = [w for w in key_q_tokens if any(ch.isdigit() for ch in w) or len(w) >= 7]
                # Build 2-word and 3-word n-grams in original query order for phrase matching
                ngrams = []
                for n in (3, 2):
                    for i in range(len(key_q_tokens) - n + 1):
                        ngrams.append(" ".join(key_q_tokens[i:i + n]))

                num_key_tokens = max(1, len(set(key_q_tokens)))
                compact_q = re.sub(r'[^a-z0-9]', '', q_clean)
                for idx, meta in enumerate(chunk_metas):
                    lower_text = meta["text"].lower()
                    lower_title = meta["title"].lower()
                    title_tokens = set(re.findall(r'[a-zA-Z0-9]{2,}', lower_title.replace("_", " ")))
                    heading_tokens = set(re.findall(r'[a-zA-Z0-9]{2,}', meta.get("section_heading", "").lower()))
                    text_tokens = set(re.findall(r'[a-zA-Z0-9]{2,}', lower_text))
                    title_overlap = sum(1 for t in expanded_tokens if t in title_tokens)
                    heading_overlap = sum(1 for t in expanded_tokens if t in heading_tokens)
                    content_overlap = sum(1 for t in expanded_tokens if t in text_tokens)
                    partial_overlap = sum(
                        1 for t in expanded_tokens
                        if len(t) >= 4 and t not in text_tokens and t not in title_tokens
                        and (any(t in tok for tok in text_tokens) or any(t in tok for tok in title_tokens))
                    )
                    compact_match_boost = 0.0
                    if len(compact_q) >= 5 and any(ch.isdigit() for ch in compact_q):
                        compact_text = re.sub(r'[^a-z0-9]', '', lower_text)
                        if compact_q in compact_text:
                            compact_match_boost = 0.70
                    matched_count = min(num_key_tokens, content_overlap + title_overlap + partial_overlap)
                    coverage_ratio = matched_count / num_key_tokens
                    id_boost = sum(0.50 for t in exact_id_tokens if t in lower_text or t in lower_title)
                    ngram_boost = 0.40 if any(ng in lower_text for ng in ngrams) else 0.0
                    phrase_boost = 0.60 if (len(q_clean) >= 3 and q_clean in lower_text) else 0.0
                    title_phrase_boost = 0.45 if (len(q_clean) >= 3 and q_clean in lower_title.replace("_", " ")) else 0.0
                    lexical_boost = (
                        (title_overlap * 0.15)
                        + (heading_overlap * 0.12)
                        + (content_overlap * 0.10)
                        + (partial_overlap * 0.18)
                        + (coverage_ratio * 0.25)
                        + id_boost
                        + ngram_boost
                        + phrase_boost
                        + title_phrase_boost
                        + compact_match_boost
                    )
                    # Prevent unrelated documents with 0 keyword hits and weak cosine similarity from mismatching
                    if lexical_boost == 0.0 and similarities[idx] < 0.30:
                        similarities[idx] = 0.0
                    else:
                        similarities[idx] += lexical_boost

            # Filter and rank
            ranked_indices = np.argsort(similarities)[::-1]
            results: List[Dict[str, Any]] = []

            for idx in ranked_indices:
                score = float(similarities[idx])
                if score < min_similarity:
                    break
                if results and score < max(0.28, results[0]["similarity"] * 0.65):
                    break
                meta = chunk_metas[idx].copy()
                meta["similarity"] = round(score, 4)
                results.append(meta)
                if len(results) >= top_k:
                    break

            return results

    def delete_document(self, user_id: int, doc_id: int) -> bool:
        """Deletes a document from the vector store while maintaining user isolation."""
        with self._get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("DELETE FROM document_chunks WHERE user_id = ? AND doc_id = ?", (user_id, doc_id))
            cursor.execute("DELETE FROM indexed_documents WHERE user_id = ? AND doc_id = ?", (user_id, doc_id))
            conn.commit()
            return cursor.rowcount > 0

    def get_user_stats(self, user_id: int) -> Dict[str, Any]:
        """Returns statistics of indexed documents and chunks for a given user."""
        with self._get_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT COUNT(*), SUM(chunk_count) FROM indexed_documents WHERE user_id = ?", (user_id,))
            doc_count, chunk_sum = cursor.fetchone()
            return {
                "user_id": user_id,
                "indexed_documents": doc_count or 0,
                "total_chunks": chunk_sum or 0
            }
