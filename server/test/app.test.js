const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../app');

let server;
let baseUrl;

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

test('protected lead listing rejects requests without a bearer token', async () => {
  const response = await fetch(`${baseUrl}/api/leads`);
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { message: 'A valid bearer token is required.' });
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
