const { expect } = require('chai');
const { api, ai, getTestUser } = require('../helpers');

function percentile(arr, p) {
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

describe('Backend & AI Load Testing Suite', function () {
  this.timeout(45000);
  let token = null;
  let userId = 18;

  before(async () => {
    const user = await getTestUser();
    if (user) {
      token = user.auth_token;
      userId = Number(user.id);
    }
  });

  it('LOAD-001: 30 concurrent GET /documents/list.php requests (0% error rate, p95 < 2500ms)', async () => {
    const total = 30;
    const latencies = [];
    const results = await Promise.all(
      Array.from({ length: total }, async () => {
        const t0 = Date.now();
        const res = await api.get('/documents/list.php', { headers: { Authorization: `Bearer ${token}` } });
        latencies.push(Date.now() - t0);
        return res.status;
      })
    );
    const failures = results.filter((s) => s !== 200).length;
    const p95 = percentile(latencies, 95);
    console.log(`      LOAD-001 stats: total=${total}, failures=${failures}, p95=${p95}ms`);
    expect(failures).to.equal(0);
    expect(p95).to.be.lessThan(2500);
  });

  it('LOAD-002: 20 concurrent GET /documents/statistics.php requests (0% error rate)', async () => {
    const total = 20;
    const latencies = [];
    const results = await Promise.all(
      Array.from({ length: total }, async () => {
        const t0 = Date.now();
        const res = await api.get('/documents/statistics.php', { headers: { Authorization: `Bearer ${token}` } });
        latencies.push(Date.now() - t0);
        return res.status;
      })
    );
    const failures = results.filter((s) => s !== 200).length;
    const p95 = percentile(latencies, 95);
    console.log(`      LOAD-002 stats: total=${total}, failures=${failures}, p95=${p95}ms`);
    expect(failures).to.equal(0);
    expect(p95).to.be.lessThan(2500);
  });

  it('LOAD-003: 15 concurrent Python AI /hybrid_chat RAG queries (0% error rate, p95 < 5000ms)', async () => {
    const queries = ['TAMILAZHAGAN', 'TN02BM5167', 'W605519967', 'HONDA MOTORCYCLE', '3005/459113804/00/B00'];
    const total = 15;
    const latencies = [];
    const results = await Promise.all(
      Array.from({ length: total }, async (_, i) => {
        const t0 = Date.now();
        const res = await ai.post('/hybrid_chat', {
          user_id: userId,
          query: queries[i % queries.length],
          conversation_history: [],
          app_stats: [],
        });
        latencies.push(Date.now() - t0);
        return res.status === 200 && res.data.success === true;
      })
    );
    const failures = results.filter((ok) => !ok).length;
    const p95 = percentile(latencies, 95);
    console.log(`      LOAD-003 stats: total=${total}, failures=${failures}, p95=${p95}ms`);
    expect(failures).to.equal(0);
    expect(p95).to.be.lessThan(5000);
  });
});
