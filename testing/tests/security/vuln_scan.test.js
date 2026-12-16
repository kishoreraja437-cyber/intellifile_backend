const { expect } = require('chai');
const { api, ai, getTestUser } = require('../helpers');

describe('Backend Vulnerability Assessment Suite', () => {
  let token = null;
  let userId = 18;

  before(async () => {
    const user = await getTestUser();
    if (user) {
      token = user.auth_token;
      userId = Number(user.id);
    }
  });

  it('VULN-001: Auth bypass attempt via forged X-User-Id without Bearer token fails', async () => {
    const res = await api.get('/documents/list.php', { headers: { 'X-User-Id': '18' } });
    expect([401, 403]).to.include(res.status);
  });

  it('VULN-002: Cross-user access with mismatched X-User-Id is blocked with 403', async () => {
    const res = await api.get('/documents/list.php', {
      headers: { Authorization: `Bearer ${token}`, 'X-User-Id': '99999' },
    });
    expect(res.status).to.equal(403);
  });

  it('VULN-003: Blind SQLi in documents/list.php search param does not leak SQL errors', async () => {
    const res = await api.get("/documents/list.php?search=' UNION SELECT 1,2,3-- ", {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status).to.equal(200);
    expect(JSON.stringify(res.data).toLowerCase()).to.not.include('sql syntax');
    expect(JSON.stringify(res.data).toLowerCase()).to.not.include('mysqli_');
  });

  it('VULN-004: Sensitive config/db.php does not expose credentials over HTTP', async () => {
    const res = await api.get('/config/db.php');
    expect(String(res.data)).to.not.include('$password');
    expect(String(res.data)).to.not.include('intellifile');
  });

  it('VULN-005: JSON responses do not expose PHP fatal/warning HTML', async () => {
    const endpoints = [
      '/documents/list.php',
      '/documents/statistics.php',
      '/reminders/list.php',
      '/auth/profile.php',
      '/auth/get_settings.php',
    ];
    for (const ep of endpoints) {
      const res = await api.get(ep, {
        headers: { Authorization: `Bearer ${token}` },
        transformResponse: [(d) => d],
      });
      expect(String(res.data)).to.not.include('<b>Warning</b>');
      expect(String(res.data)).to.not.include('<b>Fatal error</b>');
    }
  });

  it('VULN-006: Python AI microservice enforces strict user_id isolation on RAG', async () => {
    const res = await ai.post('/hybrid_chat', {
      user_id: 999999,
      query: 'TAMILAZHAGAN TN02BM5167',
      conversation_history: [],
      app_stats: [],
    });
    expect(res.status).to.equal(200);
    expect(res.data.sources).to.have.lengthOf(0);
  });

  it('VULN-007: Oversized query payload does not crash AI service', async () => {
    const huge = 'A'.repeat(25000);
    const res = await ai.post('/hybrid_chat', {
      user_id: userId,
      query: huge,
      conversation_history: [],
      app_stats: [],
    });
    expect(res.status).to.be.oneOf([200, 400, 413]);
  });

  it('VULN-008: Path traversal via document delete does not accept non-numeric ID', async () => {
    const res = await api.post(
      '/documents/delete.php',
      { id: '../../config/db.php' },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    expect([400, 404, 405]).to.include(res.status);
  });
});
