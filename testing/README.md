# IntelliFile — Automated QA Testing Suite

## Structure
- `tests/api/endpoints.test.js` — Web & API availability, auth guards, method/404 checks (`API-001`–`API-018`)
- `tests/auth/auth.test.js` — Authentication & authorization checks (`AUTH-001`–`AUTH-008`)
- `tests/db/database.test.js` — MySQL schema & data integrity checks (`DB-001`–`DB-008`)
- `tests/ai/rag.test.js` — Python AI microservice & E2E RAG retrieval checks (`AI-001`–`AI-014`)
- `tests/integration/integration.test.js` — Document, reminder, support & filter checks (`INT-001`–`INT-015`)
- `tests/security/security_perf_rel.test.js` — Security, validation, performance & reliability (`SEC-*`, `VAL-*`, `PERF-*`, `REL-*`)
- `scripts/generate_excel_report.js` — Generates Excel report from `reports/html/report.json`

## Running Tests
```bash
cd c:\xampp\htdocs\intellifile_backend\testing
npm install
npm test
npm run report:excel
```

## Latest Verified Result
- **74 / 74 passing (100%)** in `1s`
- HTML report: `reports/html/report.html`
- JSON report: `reports/html/report.json`
- Excel report: `reports/excel/IntelliFile_Test_Report_Latest.xlsx`
