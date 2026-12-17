const { after, before, beforeEach, test } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const app = require('../app');
const Lead = require('../models/Lead');
const User = require('../models/User');
const LeadActivity = require('../models/LeadActivity');

const databaseUri = process.env.MONGODB_URI;
const testSecret = 'leadharbor-integration-test-secret-at-least-32-characters';
process.env.JWT_SECRET = testSecret;

let server;
let baseUrl;
let admin;

before(async () => {
  if (!databaseUri) throw new Error('MONGODB_URI must be set for integration tests.');
  await mongoose.connect(databaseUri, { serverSelectionTimeoutMS: 10000 });
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

beforeEach(async () => {
  await Promise.all([Lead.deleteMany({}), User.deleteMany({}), LeadActivity.deleteMany({})]);
  admin = await User.create({
    username: 'integration-admin',
    password: await bcrypt.hash('IntegrationPassword!123', 10),
  });
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
  if (mongoose.connection.readyState) {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});

async function login() {
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: admin.username, password: 'IntegrationPassword!123' }),
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.ok(body.token);
  return body.token;
}

test('integration: valid credentials issue a JWT and invalid credentials are rejected', async () => {
  const token = await login();
  assert.equal(typeof token, 'string');

  const invalid = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: admin.username, password: 'incorrect-password' }),
  });
  assert.equal(invalid.status, 401);
  assert.deepEqual(await invalid.json(), { message: 'Invalid username or password.' });
});

test('integration: public inquiry is persisted and appears in authenticated lead listing', async () => {
  const created = await fetch(`${baseUrl}/api/leads`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      name: 'Jordan Lee',
      email: 'JORDAN@EXAMPLE.COM',
      source: 'Website',
      notes: 'Interested in a product demo.',
    }),
  });
  assert.equal(created.status, 201);
  const lead = await created.json();
  assert.equal(lead.email, 'jordan@example.com');
  assert.equal(lead.status, 'new');

  const token = await login();
  const listing = await fetch(`${baseUrl}/api/leads`, {
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(listing.status, 200);
  const leads = await listing.json();
  assert.equal(leads.length, 1);
  assert.equal(leads[0]._id, lead._id);
  assert.equal(leads[0].name, 'Jordan Lee');
  assert.equal(leads[0].scoring.score, 85);
  assert.equal(leads[0].scoring.tier, 'high');
  assert.ok(leads[0].scoring.reasons.length > 0);
});

test('integration: authenticated user can update lead status and notes', async () => {
  const lead = await Lead.create({
    name: 'Morgan Taylor',
    email: 'morgan@example.com',
  });
  const token = await login();
  const response = await fetch(`${baseUrl}/api/leads/${lead.id}`, {
    method: 'PUT',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ status: 'contacted', notes: 'Follow up next Tuesday.' }),
  });
  assert.equal(response.status, 200);
  const updated = await response.json();
  assert.equal(updated.status, 'contacted');
  assert.equal(updated.notes, 'Follow up next Tuesday.');
  assert.equal(updated.scoring.score, 65);
  assert.equal(updated.scoring.tier, 'medium');

  const persisted = await Lead.findById(lead.id);
  assert.equal(persisted.status, 'contacted');
  assert.equal(persisted.notes, 'Follow up next Tuesday.');
});



test('integration: analytics summarizes lead status, conversion and acquisition sources', async () => {
  await Lead.create([
    { name: 'New Lead', email: 'new@example.com', source: 'Website', status: 'new' },
    { name: 'Contacted Lead', email: 'contacted@example.com', source: 'Referral', status: 'contacted' },
    { name: 'Converted Lead', email: 'converted@example.com', source: 'Website', status: 'converted' },
  ]);
  const token = await login();
  const response = await fetch(`${baseUrl}/api/leads/analytics/overview`, {
    headers: { authorization: `Bearer ${token}` },
  });

  assert.equal(response.status, 200);
  const analytics = await response.json();
  assert.equal(analytics.total, 3);
  assert.deepEqual(analytics.statuses, { new: 1, contacted: 1, converted: 1 });
  assert.equal(analytics.conversionRate, 33.3);
  assert.deepEqual(analytics.sources, [
    { source: 'Website', count: 2 },
    { source: 'Referral', count: 1 },
  ]);
});

test('integration: lead activity records creation and authenticated updates', async () => {
  const created = await fetch(`${baseUrl}/api/leads`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      name: 'Activity Test',
      email: 'activity@example.com',
    }),
  });
  assert.equal(created.status, 201);
  const lead = await created.json();
  const token = await login();

  const updated = await fetch(`${baseUrl}/api/leads/${lead._id}`, {
    method: 'PUT',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ status: 'contacted' }),
  });
  assert.equal(updated.status, 200);

  const history = await fetch(`${baseUrl}/api/leads/${lead._id}/activities`, {
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(history.status, 200);
  const activities = await history.json();
  assert.deepEqual(activities.map((activity) => activity.action).sort(), ['created', 'updated']);
  assert.ok(activities.every((activity) => activity.leadId === lead._id));
});

test('integration: authenticated user can delete a lead permanently', async () => {
  const lead = await Lead.create({
    name: 'Casey Morgan',
    email: 'casey@example.com',
  });
  const token = await login();
  const response = await fetch(`${baseUrl}/api/leads/${lead.id}`, {
    method: 'DELETE',
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { message: 'Lead removed.' });
  assert.equal(await Lead.findById(lead.id), null);

  const history = await fetch(`${baseUrl}/api/leads/${lead.id}/activities`, {
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(history.status, 200);
  const activities = await history.json();
  assert.equal(activities[0].action, 'deleted');
});
