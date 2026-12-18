const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseCsv } = require('../services/csv');
test('CSV parser handles quoted commas, escaped quotes and multiline fields', () => {
  assert.deepEqual(parseCsv('name,email,notes\r\n"Ada Lovelace",ada@example.com,"Asked, then said ""hello""\nagain"'), [
    ['name', 'email', 'notes'], ['Ada Lovelace', 'ada@example.com', 'Asked, then said "hello"\nagain'],
  ]);
});
test('CSV parser pads short rows and ignores blank lines', () => {
  assert.deepEqual(parseCsv('name,email,source\nAda,ada@example.com\n\n'), [
    ['name', 'email', 'source'], ['Ada', 'ada@example.com', ''],
  ]);
});
test('CSV parser rejects unterminated quotes and over-wide rows', () => {
  assert.throws(() => parseCsv('name,email\n"Ada,ada@example.com'), /unterminated/);
  assert.throws(() => parseCsv('name,email\nAda,ada@example.com,extra'), /more columns/);
});
