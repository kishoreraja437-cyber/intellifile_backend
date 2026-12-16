# IntelliFile — Defect Log (Found & Fixed)

| Defect ID | Severity | Endpoint / File | Issue Found | Fix Applied | Status |
|---|---|---|---|---|---|
| DEF-001 | Medium | `auth/profile.php` | Returned HTTP `400` instead of `401` on missing/invalid Bearer token | Changed status code to `401` with clear unauthorized message | **FIXED & VERIFIED** (`API-009`, `AUTH-003`) |
| DEF-002 | Medium | `auth/get_settings.php` | Returned HTTP `400` instead of `401` on missing Bearer token | Changed status code to `401` with clear unauthorized message | **FIXED & VERIFIED** (`API-010`) |
| DEF-003 | High | `config/auth_helper.php` | `requireAuth()` compared generic `id` (`$_GET['id']` / `$input['id']`, used for document/reminder IDs) against `user_id`, causing false `403 Forbidden` on `GET /documents/detail.php?id=114` | Restricted ownership check to explicit `X-User-Id` and `user_id` parameters only | **FIXED & VERIFIED** (`INT-003`) |
| DEF-004 | High | `ai/chat.php` | Undefined `$userDocs` triggered PHP HTML warnings before JSON on SQL/keyword matches, breaking Android JSON parsing | Added `@ini_set('display_errors', '0')`, queried `content_text` by matched doc IDs, and computed per-page metadata | **FIXED & VERIFIED** (`AI-011`, `AI-012`, `REL-002`) |
| DEF-005 | High | `ai_service/app.py` & `chunker.py` | `pypdf` failed on `TWO_WHEELER_Phonepe_COI2610192023534939454752.PDF` (`257 > 256` widths) and emitted no page markers; line/para counters were document-wide | Added PyMuPDF (`fitz`) primary extractor with `--- Page N ---` markers and per-page counter resets; re-indexed 18 PDFs | **FIXED & VERIFIED** (`AI-008`, `DB-006`) |
