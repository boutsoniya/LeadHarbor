function parseCsv(input) {
  if (typeof input !== 'string') throw new TypeError('CSV input must be text.');
  input = input.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];
    if (quoted) {
      if (character === '"' && input[index + 1] === '"') { field += '"'; index += 1; }
      else if (character === '"') quoted = false;
      else field += character;
    } else if (character === '"' && field.length === 0) quoted = true;
    else if (character === ',') { row.push(field); field = ''; }
    else if (character === '\n' || character === '\r') {
      if (character === '\r' && input[index + 1] === '\n') index += 1;
      row.push(field);
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = []; field = '';
    } else field += character;
  }
  if (quoted) throw new SyntaxError('CSV contains an unterminated quoted field.');
  if (field.length || row.length) {
    row.push(field);
    if (row.some((cell) => cell.length > 0)) rows.push(row);
  }
  const width = rows[0]?.length || 0;
  if (rows.some((item) => item.length > width)) throw new SyntaxError('CSV rows must not contain more columns than the header.');
  return rows.map((item) => [...item, ...Array(Math.max(0, width - item.length)).fill('')]);
}
module.exports = { parseCsv };
