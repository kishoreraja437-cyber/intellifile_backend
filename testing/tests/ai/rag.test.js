const { expect } = require('chai');
const { ai, api, getTestUser } = require('../helpers');

describe('AI, SLM & RAG Retrieval Suite', () => {
  let token = null;
  let userId = 18;

  before(async () => {
    const user = await getTestUser();
    if (user) {
      token = user.auth_token;
      userId = Number(user.id);
    }
  });

  it('AI-001: Python AI microservice responds 200 on /health', async () => {
    const res = await ai.get('/health');
    expect(res.status).to.equal(200);
  });

  it('AI-002: RAG retrieves Bike Insurance PDF by owner name', async () => {
    const res = await ai.post('/hybrid_chat', { user_id: userId, query: 'TAMILAZHAGAN', conversation_history: [], app_stats: [] });
    expect(res.status).to.equal(200);
    expect(res.data.success).to.equal(true);
    expect(res.data.sources.length).to.be.greaterThan(0);
    expect(res.data.sources[0].title).to.include('TWO_WHEELER');
  });

  it('AI-003: RAG retrieves Bike Insurance PDF by registration number', async () => {
    const res = await ai.post('/hybrid_chat', { user_id: userId, query: 'TN02BM5167', conversation_history: [], app_stats: [] });
    expect(res.status).to.equal(200);
    expect(res.data.sources.length).to.be.greaterThan(0);
    expect(res.data.sources[0].title).to.include('TWO_WHEELER');
  });

  it('AI-004: RAG retrieves Bike Insurance PDF by spaced registration number', async () => {
    const res = await ai.post('/hybrid_chat', { user_id: userId, query: 'TN 02 BM 5167', conversation_history: [], app_stats: [] });
    expect(res.status).to.equal(200);
    expect(res.data.sources.length).to.be.greaterThan(0);
    expect(res.data.sources[0].title).to.include('TWO_WHEELER');
  });

  it('AI-005: RAG retrieves Bike Insurance PDF by policy number', async () => {
    const res = await ai.post('/hybrid_chat', { user_id: userId, query: '3005/459113804/00/B00', conversation_history: [], app_stats: [] });
    expect(res.status).to.equal(200);
    expect(res.data.sources.length).to.be.greaterThan(0);
    expect(res.data.sources[0].title).to.include('TWO_WHEELER');
  });

  it('AI-006: RAG retrieves Bike Insurance PDF by reference number', async () => {
    const res = await ai.post('/hybrid_chat', { user_id: userId, query: 'W605519967', conversation_history: [], app_stats: [] });
    expect(res.status).to.equal(200);
    expect(res.data.sources.length).to.be.greaterThan(0);
    expect(res.data.sources[0].title).to.include('TWO_WHEELER');
  });

  it('AI-007: RAG retrieves Bike Insurance PDF by bike model', async () => {
    const res = await ai.post('/hybrid_chat', { user_id: userId, query: 'HONDA MOTORCYCLE', conversation_history: [], app_stats: [] });
    expect(res.status).to.equal(200);
    expect(res.data.sources.length).to.be.greaterThan(0);
    expect(res.data.sources[0].title).to.include('TWO_WHEELER');
  });

  it('AI-008: RAG returns exact 1-based page, paragraph, and line range', async () => {
    const res = await ai.post('/hybrid_chat', { user_id: userId, query: 'TN02BM5167', conversation_history: [], app_stats: [] });
    const src = res.data.sources[0];
    expect(src.page).to.be.a('number').and.at.least(1);
    expect(src.paragraph_num).to.be.a('number').and.at.least(1);
    expect(src.line_start).to.be.a('number').and.at.least(1);
    expect(src.line_end).to.be.a('number').and.at.least(src.line_start);
  });

  it('AI-009: RAG returns 0 sources for genuinely non-existent content', async () => {
    const res = await ai.post('/hybrid_chat', { user_id: userId, query: 'xyznonexistent987654', conversation_history: [], app_stats: [] });
    expect(res.status).to.equal(200);
    expect(res.data.sources.length).to.equal(0);
  });

  it('AI-010: RAG enforces strict user isolation (other user cannot see doc 114)', async () => {
    const res = await ai.post('/hybrid_chat', { user_id: 99999, query: 'TN02BM5167', conversation_history: [], app_stats: [] });
    expect(res.status).to.equal(200);
    expect(res.data.sources.length).to.equal(0);
  });

  it('AI-011: E2E PHP /ai/chat.php returns clean JSON with NO HTML warnings', async () => {
    const res = await api.post('/ai/chat.php', { message: 'TAMILAZHAGAN' }, { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).to.equal(200);
    expect(res.data).to.be.an('object');
    expect(res.data.success).to.equal(true);
    const files = (res.data.message && res.data.message.files) || res.data.related_files || [];
    expect(files.length).to.be.greaterThan(0);
    expect(files[0].title).to.include('TWO_WHEELER');
    expect(files[0].page).to.equal(1);
    expect(files[0].line_start).to.be.at.least(1);
  });

  it('AI-012: E2E PHP /ai/chat.php returns exact location for TN02BM5167', async () => {
    const res = await api.post('/ai/chat.php', { message: 'TN02BM5167' }, { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).to.equal(200);
    const files = (res.data.message && res.data.message.files) || res.data.related_files || [];
    expect(files.length).to.be.greaterThan(0);
    expect(files[0].line_start).to.be.greaterThan(1);
  });

  it('AI-013: RAG handles app_stats as empty array [] without failing', async () => {
    const res = await ai.post('/hybrid_chat', { user_id: userId, query: 'W605519967', conversation_history: [], app_stats: [] });
    expect(res.status).to.equal(200);
    expect(res.data.sources.length).to.be.greaterThan(0);
  });

  it('AI-014: RAG handles partial keyword matching (prefix)', async () => {
    const res = await ai.post('/hybrid_chat', { user_id: userId, query: 'TAMILAZH', conversation_history: [], app_stats: [] });
    expect(res.status).to.equal(200);
    expect(res.data.sources.length).to.be.greaterThan(0);
  });
});
