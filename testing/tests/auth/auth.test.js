const { expect } = require('chai');
const { api, getTestUser } = require('../helpers');

describe('Authentication & Authorization Suite', () => {
  let token = null;

  before(async () => {
    const user = await getTestUser();
    token = user ? user.auth_token : null;
  });

  it('AUTH-001: Login rejects empty credentials', async () => {
    const res = await api.post('/auth/login.php', {});
    expect(res.status).to.be.oneOf([400, 401, 422]);
    expect(res.data.success).to.equal(false);
  });

  it('AUTH-002: Login rejects invalid password', async () => {
    const res = await api.post('/auth/login.php', { email: 'kishoreraja437@gmail.com', password: 'WrongPassword!123' });
    expect(res.status).to.be.oneOf([400, 401]);
    expect(res.data.success).to.equal(false);
  });

  it('AUTH-003: Profile endpoint rejects malformed bearer token', async () => {
    const res = await api.get('/auth/profile.php', { headers: { Authorization: 'Bearer invalid_token_000' } });
    expect(res.status).to.equal(401);
  });

  it('AUTH-004: Documents list rejects empty bearer token', async () => {
    const res = await api.get('/documents/list.php', { headers: { Authorization: 'Bearer ' } });
    expect(res.status).to.equal(401);
  });

  it('AUTH-005: AI chat rejects unauthenticated POST request', async () => {
    const res = await api.post('/ai/chat.php', { message: 'hello' });
    expect(res.status).to.be.oneOf([401, 403]);
  });

  it('AUTH-006: Valid bearer token authorizes profile access', async () => {
    const res = await api.get('/auth/profile.php', { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).to.equal(200);
    expect(res.data.success).to.equal(true);
  });

  it('AUTH-007: Signup rejects missing required fields', async () => {
    const res = await api.post('/auth/signup.php', { email: 'incomplete@example.com' });
    expect(res.status).to.be.oneOf([400, 422]);
    expect(res.data.success).to.equal(false);
  });

  it('AUTH-008: Change password rejects unauthenticated request', async () => {
    const res = await api.post('/auth/change_password.php', { old_password: 'a', new_password: 'b' });
    expect(res.status).to.be.oneOf([401, 403]);
  });
});
