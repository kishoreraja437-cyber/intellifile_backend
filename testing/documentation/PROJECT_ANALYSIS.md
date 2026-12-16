# IntelliFile — Project Analysis

## Workspace Structure
- **Android Application:** `C:\Users\SCAD\AndroidStudioProjects\intellifile` (Kotlin, Jetpack Compose, Retrofit, package `com.simats.intellifile`)
- **Web Application:** `C:\intellifile web\web-app` (React, TypeScript, Vite, Tailwind CSS, port `5173`)
- **Backend API:** `C:\xampp\htdocs\intellifile_backend` (PHP 8.x on Apache, MySQL `intellifile` database)
- **AI / RAG Microservice:** `C:\xampp\htdocs\intellifile_backend\ai_service` (Python 3.11 HTTP service on `http://127.0.0.1:5000`, PyMuPDF/`fitz`, `pypdf`, SQLite `vector_store.db`)
- **Automated Testing Suite:** `C:\xampp\htdocs\intellifile_backend\testing` (Node.js, Mocha, Chai, Axios, `mysql2`, Mochawesome, ExcelJS)

## Key Data Flow
1. Android / Web client authenticates via `/auth/login.php` and receives a Bearer token (`users.auth_token`).
2. Documents uploaded to `/documents/upload.php` are saved under `uploads/documents/`, extracted via Python `/extract_text` (PyMuPDF primary with 1-based `--- Page N ---` markers, `pypdf` fallback), persisted in MySQL `documents`, and indexed into `ai_service/storage/vector_store.db`.
3. AI Chat queries go through `/ai/chat.php` → Python `/hybrid_chat` (hybrid dense cosine + exact phrase + partial keyword + normalized alphanumeric ID matching) → grounded response with exact 1-based page, paragraph, and line range metadata.

## Environment Status
- Node.js `v26.14.0`, npm `11.21.3` — available
- Apache / PHP / MySQL — live (`http://localhost/intellifile_backend`)
- Python AI microservice — live (`http://127.0.0.1:5000`)
- Vite Web dev server — live (`http://localhost:5173`)
- Java / Android SDK / `adb` / Appium — **not installed on PATH** (Android UI automation cannot execute in this environment)
