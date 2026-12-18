const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const app = require('../app');

const testSecret = 'leadharbor-test-secret-at-least-32-characters';
process.env.JWT_SECRET = testSecret;

let server;
let baseUrl;
const validToken = () => jwt.sign(
  { user: { id: '507f1f77bcf86cd799439011' } },
  testSecret,
  { expiresIn: '1h', issuer: 'leadharbor-api', audience: 'leadharbor-client' }
);
const authHeaders = () => ({ authorization: `Bearer ${validToken()}` });

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test('health endpoint reports the API as available', async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok', service: 'leadharbor-api' });
});

test('readiness endpoint fails closed when MongoDB is disconnected', async () => {
  assert.notEqual(mongoose.connection.readyState, 1);
  const response = await fetch(`${baseUrl}/api/health/ready`);
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {
    status: 'not_ready',
    service: 'leadharbor-api',
    checks: { database: 'disconnected' },
  });
});

test('unknown API routes return a JSON 404', async () => {
  const response = await fetch(`${baseUrl}/api/not-a-route`);
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { message: 'Route not found' });
});

test('login rejects missing credentials before database access', async () => {
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: '', password: '' }),
  });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { message: 'Username and password are required.' });
});

test('public lead endpoint rejects invalid input before database access', async () => {
  const response = await fetch(`${baseUrl}/api/leads`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'A', email: 'not-an-email', notes: 'hello' }),
  });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { message: 'Name must be between 2 and 100 characters.' });
});

test('CSV import and export endpoints require authentication', async () => {
  const importResponse = await fetch(`${baseUrl}/api/leads/import`, { method: 'POST', headers: { 'content-type': 'text/csv' }, body: 'name,email\\nExample,example@example.com' });
  const exportResponse = await fetch(`${baseUrl}/api/leads/export.csv`);
  assert.equal(importResponse.status, 401);
  assert.equal(exportResponse.status, 401);
});

test('protected lead listing rejects requests without a bearer token', async () => {
  const response = await fetch(`${baseUrl}/api/leads`);
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { message: 'A valid bearer token is required.' });
});

test('protected routes reject malformed bearer authorization headers', async () => {
  for (const authorization of ['Basic abc', 'Bearer', 'Bearer token extra']) {
    const response = await fetch(`${baseUrl}/api/leads`, { headers: { authorization } });
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { message: 'A valid bearer token is required.' });
  }
});

test('protected routes reject invalid JWTs before database access', async () => {
  const response = await fetch(`${baseUrl}/api/leads`, {
    headers: { authorization: 'Bearer definitely-not-a-jwt' },
  });
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { message: 'Session is invalid or expired.' });
});

test('lead update rejects malformed identifiers before database access', async () => {
  const response = await fetch(`${baseUrl}/api/leads/not-an-object-id`, {
    method: 'PUT',
    headers: { ...authHeaders(), 'content-type': 'application/json' },
    body: JSON.stringify({ status: 'contacted' }),
  });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { message: 'Invalid lead identifier.' });
});

test('lead deletion rejects malformed identifiers before database access', async () => {
  const response = await fetch(`${baseUrl}/api/leads/not-an-object-id`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { message: 'Invalid lead identifier.' });
});

test('lead update rejects unsupported statuses before database access', async () => {
  const response = await fetch(`${baseUrl}/api/leads/507f1f77bcf86cd799439011`, {
    method: 'PUT',
    headers: { ...authHeaders(), 'content-type': 'application/json' },
    body: JSON.stringify({ status: 'archived' }),
  });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { message: 'Invalid lead status.' });
});

test('lead update rejects empty or unsupported update payloads', async () => {
  const response = await fetch(`${baseUrl}/api/leads/507f1f77bcf86cd799439011`, {
    method: 'PUT',
    headers: { ...authHeaders(), 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Attempted privilege escalation' }),
  });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { message: 'At least one valid field is required.' });
});

test('public lead endpoint validates email format', async () => {
  const response = await fetch(`${baseUrl}/api/leads`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Taylor Morgan', email: 'not-an-email', notes: 'Please contact me.' }),
  });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { message: 'A valid email address is required.' });
});
