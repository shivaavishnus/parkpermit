/** Minimal RFC 4180 CSV writer and reader (quotes, commas, newlines). No dependencies. */

const needsQuotes = /[",\n\r]/;
const cell = (v) => {
  const s = v === null || v === undefined ? '' : String(v);
  return needsQuotes.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** rows: array of objects. headers default to the first row's keys, in order. */
export function toCsv(rows, headers = Object.keys(rows[0] ?? {})) {
  return (
    [headers.join(','), ...rows.map((r) => headers.map((h) => cell(r[h])).join(','))].join('\n') +
    '\n'
  );
}

/** Parse CSV text into objects keyed by the header row. */
export function parseCsv(text) {
  const records = [];
  let field = '';
  let row = [];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      records.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field !== '' || row.length) {
    row.push(field);
    records.push(row);
  }
  const [headers = [], ...data] = records.filter((r) => !(r.length === 1 && r[0] === ''));
  return data.map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i] ?? ''])));
}
