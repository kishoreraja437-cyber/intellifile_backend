const { expect } = require('chai');
const { api, ai, getTestUser } = require('../helpers');

describe('Defensive Security, Validation, Performance & Reliability Suite', () => {
  let token = null;
  let userId = 18;

  before(async () => {
    const user = await getTestUser();
    if (user) {
      token = user.auth_token;
      userId = Number(user.id);
    }
  });

  it('SEC-001: SQL injection payload in login email is rejected safely', async () => {
    const res = await api.post('/auth/login.php', { email: "' OR '1'='1", password: 'x' });
    expect(res.status).to.be.oneOf([400, 401, 422]);
    expect(res.data.success).to.equal(false);
  });

  it('SEC-002: SQL injection payload in AI chat does not expose stack trace', async () => {
    const res = await api.post('/ai/chat.php', { message: "'; DROP TABLE documents; --" }, { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).to.equal(200);
    expect(JSON.stringify(res.data)).to.not.include('mysqli_sql_exception');
  });

  it('SEC-003: Path traversal attempt on documents/detail.php is rejected', async () => {
    const res = await api.get('/documents/detail.php?id=../../config/db.php', { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).to.be.oneOf([400, 404]);
  });

  it('SEC-004: XSS payload in AI chat response returns valid JSON without HTML error leak', async () => {
    const res = await api.post('/ai/chat.php', { message: '<script>alert(1)</script>' }, { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).to.equal(200);
    expect(res.data).to.be.an('object');
  });

  it('VAL-001: Empty message in /ai/chat.php is rejected gracefully', async () => {
    const res = await api.post('/ai/chat.php', { message: '' }, { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).to.be.oneOf([400, 422]);
  });

  it('VAL-002: Negative document ID in /documents/detail.php returns error', async () => {
    const res = await api.get('/documents/detail.php?id=-1', { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).to.be.oneOf([400, 404]);
  });

  it('VAL-003: Empty query to Python /hybrid_chat returns 400', async () => {
    const res = await ai.post('/hybrid_chat', { user_id: userId, query: '' });
    expect(res.status).to.equal(400);
  });

  it('PERF-001: GET /documents/list.php responds within 2000ms', async () => {
    const t0 = Date.now();
    const res = await api.get('/documents/list.php', { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).to.equal(200);
    expect(Date.now() - t0).to.be.lessThan(2000);
  });

  it('PERF-002: Python AI /hybrid_chat responds within 5000ms', async () => {
    const t0 = Date.now();
    const res = await ai.post('/hybrid_chat', { user_id: userId, query: 'TN02BM5167', conversation_history: [], app_stats: [] });
    expect(res.status).to.equal(200);
    expect(Date.now() - t0).to.be.lessThan(5000);
  });

  it('REL-001: Concurrent /hybrid_chat requests all succeed', async () => {
    const queries = ['TAMILAZHAGAN', 'TN02BM5167', 'W605519967'];
    const results = await Promise.all(
      queries.map((q) => ai.post('/hybrid_chat', { user_id: userId, query: q, conversation_history: [], app_stats: [] }))
    );
    results.forEach((res) => {
      expect(res.status).to.equal(200);
      expect(res.data.success).to.equal(true);
    });
  });

  it('REL-002: Response bodies from /ai/chat.php are never prefixed with PHP warnings', async () => {
    const res = await api.post('/ai/chat.php', { message: 'W605519967' }, { headers: { Authorization: `Bearer ${token}` }, transformResponse: [(d) => d] });
    expect(String(res.data).trimStart().startsWith('{')).to.equal(true);
  });
});
