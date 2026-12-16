const { expect } = require('chai');
const { api, getTestUser, getDb } = require('../helpers');

describe('Integration, Documents, Reminders & Support Suite', () => {
  let token = null;
  let userId = 18;
  let sampleDocId = null;

  before(async () => {
    const user = await getTestUser();
    if (user) {
      token = user.auth_token;
      userId = Number(user.id);
    }
    const conn = await getDb();
    try {
      const [rows] = await conn.query('SELECT id FROM documents WHERE user_id = ? LIMIT 1', [userId]);
      if (rows.length > 0) sampleDocId = Number(rows[0].id);
    } finally {
      await conn.end();
    }
  });

  it('INT-001: Authenticated GET /documents/recent.php returns JSON array', async () => {
    const res = await api.get('/documents/recent.php', { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).to.equal(200);
    expect(res.data.success).to.equal(true);
  });

  it('INT-002: Authenticated GET /documents/saved.php returns JSON success', async () => {
    const res = await api.get('/documents/saved.php', { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).to.equal(200);
    expect(res.data.success).to.equal(true);
  });

  it('INT-003: Authenticated GET /documents/detail.php returns details for real doc', async () => {
    expect(sampleDocId).to.be.a('number');
    const res = await api.get(`/documents/detail.php?id=${sampleDocId}`, { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).to.equal(200);
    expect(res.data.success).to.equal(true);
  });

  it('INT-004: Authenticated GET /documents/get_insight.php returns JSON for real doc', async () => {
    const res = await api.get(`/documents/get_insight.php?document_id=${sampleDocId}`, { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).to.be.oneOf([200, 404]);
    expect(res.data).to.be.an('object');
  });

  it('INT-005: Authenticated GET /reminders/due.php returns JSON success', async () => {
    const res = await api.get('/reminders/due.php', { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).to.equal(200);
    expect(res.data.success).to.equal(true);
  });

  it('INT-006: Authenticated GET /auth/get_settings.php returns user settings', async () => {
    const res = await api.get('/auth/get_settings.php', { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).to.equal(200);
    expect(res.data.success).to.equal(true);
  });

  it('INT-007: Support contact rejects empty POST cleanly', async () => {
    const res = await api.post('/support/contact.php', {});
    expect(res.status).to.be.oneOf([400, 401, 422]);
    expect(res.data).to.be.an('object');
  });

  it('INT-008: Support feedback rejects empty POST cleanly', async () => {
    const res = await api.post('/support/feedback.php', {});
    expect(res.status).to.be.oneOf([400, 401, 422]);
    expect(res.data).to.be.an('object');
  });

  it('INT-009: AI search endpoint returns valid JSON for authenticated search', async () => {
    const res = await api.get('/ai/search.php?q=TWO_WHEELER', { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).to.be.oneOf([200, 400, 405]);
    expect(res.data).to.be.an('object');
  });

  it('INT-010: Reminder list supports status filtering without errors', async () => {
    const res = await api.get('/reminders/list.php?status=active', { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).to.equal(200);
    expect(res.data.success).to.equal(true);
  });

  it('INT-011: Document list supports priority filter IMPORTANT', async () => {
    const res = await api.get('/documents/list.php?priority=IMPORTANT', { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).to.equal(200);
    expect(res.data.success).to.equal(true);
  });

  it('INT-012: Document list supports priority filter NORMAL', async () => {
    const res = await api.get('/documents/list.php?priority=NORMAL', { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).to.equal(200);
    expect(res.data.success).to.equal(true);
  });

  it('INT-013: Document list supports priority filter LOW', async () => {
    const res = await api.get('/documents/list.php?priority=LOW', { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).to.equal(200);
    expect(res.data.success).to.equal(true);
  });

  it('INT-014: Document list supports format filter PDF', async () => {
    const res = await api.get('/documents/list.php?format=PDF', { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).to.equal(200);
    expect(res.data.success).to.equal(true);
  });

  it('INT-015: Document list supports search query parameter', async () => {
    const res = await api.get('/documents/list.php?search=TWO_WHEELER', { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).to.equal(200);
    expect(res.data.success).to.equal(true);
  });
});
