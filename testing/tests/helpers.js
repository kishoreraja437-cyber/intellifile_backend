require('dotenv').config();
const axios = require('axios');
const mysql = require('mysql2/promise');

const WEB_URL = process.env.WEB_BASE_URL || 'http://localhost:5173';
const API_URL = process.env.API_BASE_URL || 'http://localhost/intellifile_backend';
const AI_URL = process.env.AI_BASE_URL || 'http://127.0.0.1:5000';

const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'intellifile',
};

const api = axios.create({
  baseURL: API_URL,
  timeout: 15000,
  validateStatus: () => true,
});

const ai = axios.create({
  baseURL: AI_URL,
  timeout: 15000,
  validateStatus: () => true,
});

async function getDb() {
  return mysql.createConnection(dbConfig);
}

async function getTestUser() {
  const conn = await getDb();
  try {
    const [rows] = await conn.query(
      "SELECT id, email, auth_token FROM users WHERE auth_token IS NOT NULL AND auth_token != '' AND id = 18 LIMIT 1"
    );
    if (rows.length > 0) return rows[0];
    const [fallback] = await conn.query(
      "SELECT id, email, auth_token FROM users WHERE auth_token IS NOT NULL AND auth_token != '' LIMIT 1"
    );
    return fallback[0] || null;
  } finally {
    await conn.end();
  }
}

module.exports = { WEB_URL, API_URL, AI_URL, api, ai, getDb, getTestUser };
