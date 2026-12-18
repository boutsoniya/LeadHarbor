const { after, before, beforeEach, test } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
process.env.NODE_ENV = 'test';
const app = require('../app');
const Lead = require('../models/Lead');
const User = require('../models/User');
const LeadActivity = require('../models/LeadActivity');
const FollowUp = require('../models/FollowUp');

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
  await Promise.all([Lead.deleteMany({}), User.deleteMany({}), LeadActivity.deleteMany({}), FollowUp.deleteMany({})]);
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

test('integration: readiness endpoint reports connected MongoDB', async () => {
  const response = await fetch(`${baseUrl}/api/health/ready`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    status: 'ok',
    service: 'leadharbor-api',
    checks: { database: 'connected' },
  });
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
  const result = await listing.json();
  assert.equal(result.items.length, 1);
  assert.equal(result.pagination.total, 1);
  assert.equal(result.pagination.page, 1);
  assert.equal(result.items[0]._id, lead._id);
  assert.equal(result.items[0].name, 'Jordan Lee');
  assert.equal(result.items[0].scoring.score, 75);
  assert.equal(result.items[0].scoring.tier, 'high');
  assert.ok(result.items[0].scoring.reasons.length > 0);
});


test('integration: lead listing searches, filters, sorts and paginates on the server', async () => {
  await Lead.create([
    { name: 'Alice North', email: 'alice@north.example', source: 'Referral', status: 'new', notes: 'Interested in a detailed enterprise product walkthrough.' },
    { name: 'Bob South', email: 'bob@south.example', source: 'Website', status: 'contacted' },
    { name: 'Carla West', email: 'carla@west.example', source: 'Referral', status: 'converted' },
    { name: 'Daniel East', email: 'daniel@east.example', source: 'Partner', status: 'new' },
  ]);
  const token = await login();
  const headers = { authorization: `Bearer ${token}` };

  const searchResponse = await fetch(`${baseUrl}/api/leads?search=ALICE&page=1&pageSize=2`, { headers });
  assert.equal(searchResponse.status, 200);
  const searchResult = await searchResponse.json();
  assert.equal(searchResult.pagination.total, 1);
  assert.equal(searchResult.items[0].name, 'Alice North');

  const filteredResponse = await fetch(`${baseUrl}/api/leads?status=new&source=Referral`, { headers });
  const filtered = await filteredResponse.json();
  assert.equal(filtered.pagination.total, 1);
  assert.equal(filtered.items[0].name, 'Alice North');

  const pageResponse = await fetch(`${baseUrl}/api/leads?sort=oldest&page=1&pageSize=2`, { headers });
  const firstPage = await pageResponse.json();
  assert.equal(firstPage.pagination.total, 4);
  assert.equal(firstPage.pagination.totalPages, 2);
  assert.equal(firstPage.items.length, 2);
  assert.equal(firstPage.items[0].name, 'Alice North');

  const secondResponse = await fetch(`${baseUrl}/api/leads?sort=oldest&page=2&pageSize=2`, { headers });
  const secondPage = await secondResponse.json();
  assert.equal(secondPage.items.length, 2);
  assert.notEqual(firstPage.items[0]._id, secondPage.items[0]._id);

  const priorityResponse = await fetch(`${baseUrl}/api/leads?priority=closed`, { headers });
  const priority = await priorityResponse.json();
  assert.equal(priority.pagination.total, 1);
  assert.equal(priority.items[0].name, 'Carla West');

  const invalid = await fetch(`${baseUrl}/api/leads?status=unknown`, { headers });
  assert.equal(invalid.status, 400);
});

test('integration: CSV import and export are authenticated', async () => {
  await Lead.create({ name: 'Existing Lead', email: 'existing@example.com' });
  const token = await login();
  const response = await fetch(baseUrl + '/api/leads/import', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + token, 'content-type': 'text/csv' },
    body: ['name,email', 'Imported Lead,imported@example.com', 'Duplicate,existing@example.com'].join('\n'),
  });
  assert.equal(response.status, 200);
  const summary = await response.json();
  assert.equal(summary.created, 1);
  assert.equal(summary.skipped, 1);
  assert.equal(summary.errors.length, 1);
  const exported = await fetch(baseUrl + '/api/leads/export.csv', { headers: { authorization: 'Bearer ' + token } });
  assert.equal(exported.status, 200);
  assert.match(await exported.text(), /imported@example.com/);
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
  assert.equal(updated.scoring.score, 75);
  assert.equal(updated.scoring.tier, 'high');

  const persisted = await Lead.findById(lead.id);
  assert.equal(persisted.status, 'contacted');
  assert.equal(persisted.notes, 'Follow up next Tuesday.');
});



test('integration: follow-up reminders persist, appear in the due queue and can be completed', async () => {
  const lead = await Lead.create({
    name: 'Reminder Test',
    email: 'reminder@example.com',
  });
  const token = await login();
  const dueAt = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();
  const created = await fetch(`${baseUrl}/api/leads/${lead.id}/follow-ups`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ title: 'Send product proposal', notes: 'Include the revised pricing.', dueAt }),
  });
  assert.equal(created.status, 201);
  const reminder = await created.json();
  assert.equal(reminder.status, 'pending');
  assert.equal(reminder.title, 'Send product proposal');
  assert.equal(reminder.leadId, lead.id);

  const queueResponse = await fetch(`${baseUrl}/api/leads/follow-ups/overview`, {
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(queueResponse.status, 200);
  const queue = await queueResponse.json();
  assert.equal(queue.upcomingCount, 1);
  assert.equal(queue.upcoming[0].leadId.name, 'Reminder Test');

  const listResponse = await fetch(`${baseUrl}/api/leads/${lead.id}/follow-ups`, {
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(listResponse.status, 200);
  assert.equal((await listResponse.json()).length, 1);

  const completed = await fetch(`${baseUrl}/api/leads/${lead.id}/follow-ups/${reminder._id}`, {
    method: 'PATCH',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ status: 'completed' }),
  });
  assert.equal(completed.status, 200);
  const completedReminder = await completed.json();
  assert.equal(completedReminder.status, 'completed');
  assert.ok(completedReminder.completedAt);

  const historyResponse = await fetch(`${baseUrl}/api/leads/${lead.id}/activities`, {
    headers: { authorization: `Bearer ${token}` },
  });
  const history = await historyResponse.json();
  assert.ok(history.some((item) => item.action === 'reminder_created'));
  assert.ok(history.some((item) => item.action === 'reminder_completed'));
});

test('integration: overdue reminders are surfaced and can be cancelled', async () => {
  const lead = await Lead.create({ name: 'Overdue Lead', email: 'overdue@example.com' });
  const token = await login();
  const created = await fetch(`${baseUrl}/api/leads/${lead.id}/follow-ups`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      title: 'Review overdue inquiry',
      dueAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
    }),
  });
  assert.equal(created.status, 201);
  const reminder = await created.json();

  const queueResponse = await fetch(`${baseUrl}/api/leads/follow-ups/overview`, {
    headers: { authorization: `Bearer ${token}` },
  });
  const queue = await queueResponse.json();
  assert.equal(queue.overdueCount, 1);
  assert.equal(queue.overdue[0]._id, reminder._id);

  const cancelled = await fetch(`${baseUrl}/api/leads/${lead.id}/follow-ups/${reminder._id}`, {
    method: 'PATCH',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ status: 'cancelled' }),
  });
  assert.equal(cancelled.status, 200);
  assert.equal((await cancelled.json()).status, 'cancelled');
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
