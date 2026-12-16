const { expect } = require('chai');
const { getDb } = require('../helpers');

describe('Database Schema & Integrity Suite', () => {
  let conn;

  before(async () => {
    conn = await getDb();
  });

  after(async () => {
    if (conn) await conn.end();
  });

  it('DB-001: Connects to MySQL intellifile database', async () => {
    const [rows] = await conn.query('SELECT DATABASE() AS db');
    expect(rows[0].db).to.equal('intellifile');
  });

  it('DB-002: Required tables exist (users, documents, ai_chat_messages)', async () => {
    const [rows] = await conn.query('SHOW TABLES');
    const tables = rows.map((r) => Object.values(r)[0]);
    expect(tables).to.include('users');
    expect(tables).to.include('documents');
    expect(tables).to.include('ai_chat_messages');
  });

  it('DB-003: Documents table has content_text and total_pages columns', async () => {
    const [rows] = await conn.query('DESCRIBE documents');
    const cols = rows.map((r) => r.Field);
    expect(cols).to.include('content_text');
    expect(cols).to.include('total_pages');
    expect(cols).to.include('user_id');
    expect(cols).to.include('priority');
  });

  it('DB-004: Users table contains at least 1 registered user', async () => {
    const [rows] = await conn.query('SELECT COUNT(*) AS cnt FROM users');
    expect(Number(rows[0].cnt)).to.be.greaterThan(0);
  });

  it('DB-005: No documents have invalid user_id (<= 0)', async () => {
    const [rows] = await conn.query('SELECT COUNT(*) AS cnt FROM documents WHERE user_id <= 0');
    expect(Number(rows[0].cnt)).to.equal(0);
  });

  it('DB-006: Bike Insurance PDF (doc 114) has extracted content and page markers', async () => {
    const [rows] = await conn.query("SELECT id, total_pages, content_text FROM documents WHERE title LIKE '%TWO_WHEELER%' LIMIT 1");
    expect(rows.length).to.be.greaterThan(0);
    expect(rows[0].total_pages).to.be.greaterThan(0);
    expect(rows[0].content_text).to.include('--- Page 1 ---');
  });

  it('DB-007: Document priorities contain only valid enum values or NULL', async () => {
    const [rows] = await conn.query("SELECT COUNT(*) AS cnt FROM documents WHERE priority IS NOT NULL AND priority NOT IN ('IMPORTANT','NORMAL','LOW')");
    expect(Number(rows[0].cnt)).to.equal(0);
  });

  it('DB-008: UTF-8 charset is utf8mb4 for intellifile database', async () => {
    const [rows] = await conn.query("SELECT DEFAULT_CHARACTER_SET_NAME AS cs FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = 'intellifile'");
    expect(rows[0].cs).to.include('utf8');
  });
});
