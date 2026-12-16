const { expect } = require('chai');
const axios = require('axios');
const { WEB_URL, api, getTestUser } = require('../helpers');

describe('Backend API & Web Availability Suite', () => {
  let token = null;

  before(async () => {
    const user = await getTestUser();
    token = user ? user.auth_token : null;
  });

  it('API-001: Web frontend dev server responds 200', async () => {
    const res = await axios.get(WEB_URL, { timeout: 10000, validateStatus: () => true });
    expect(res.status).to.equal(200);
    expect(String(res.data)).to.include('html');
  });

  const protectedEndpoints = [
    ['API-002', 'get', '/documents/list.php'],
    ['API-003', 'get', '/documents/recent.php'],
    ['API-004', 'get', '/documents/saved.php'],
    ['API-005', 'get', '/documents/statistics.php'],
    ['API-006', 'get', '/reminders/list.php'],
    ['API-007', 'get', '/reminders/due.php'],
    ['API-008', 'get', '/ai/history.php'],
    ['API-009', 'get', '/auth/profile.php'],
    ['API-010', 'get', '/auth/get_settings.php'],
  ];

  protectedEndpoints.forEach(([id, method, path]) => {
    it(`${id}: Protected endpoint ${path} rejects unauthenticated request with 401`, async () => {
      const res = await api[method](path);
      expect([401, 403]).to.include(res.status);
    });
  });

  it('API-011: Authenticated GET /documents/list.php returns JSON success', async () => {
    expect(token).to.be.a('string');
    const res = await api.get('/documents/list.php', { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).to.equal(200);
    expect(res.data).to.be.an('object');
    expect(res.data.success).to.equal(true);
  });

  it('API-012: Authenticated GET /documents/statistics.php returns statistics object', async () => {
    const res = await api.get('/documents/statistics.php', { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).to.equal(200);
    expect(res.data).to.be.an('object');
    expect(res.data.success).to.equal(true);
  });

  it('API-013: Authenticated GET /reminders/list.php returns JSON success', async () => {
    const res = await api.get('/reminders/list.php', { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).to.equal(200);
    expect(res.data.success).to.equal(true);
  });

  it('API-014: Authenticated GET /ai/history.php returns JSON success', async () => {
    const res = await api.get('/ai/history.php', { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).to.equal(200);
    expect(res.data.success).to.equal(true);
  });

  it('API-015: Authenticated GET /auth/profile.php returns user profile', async () => {
    const res = await api.get('/auth/profile.php', { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).to.equal(200);
    expect(res.data.success).to.equal(true);
  });

  it('API-016: Wrong HTTP method on /documents/upload.php returns 405', async () => {
    const res = await api.get('/documents/upload.php');
    expect(res.status).to.equal(405);
  });

  it('API-017: Wrong HTTP method on /ai/chat.php returns 405', async () => {
    const res = await api.get('/ai/chat.php');
    expect(res.status).to.equal(405);
  });

  it('API-018: Non-existent endpoint returns 404', async () => {
    const res = await api.get('/nonexistent_endpoint_xyz.php');
    expect(res.status).to.equal(404);
  });
});
