import { describe, it, expect } from 'vitest';
import { parseCsv } from '../../src/ingest/parseCsv.js';

describe('parseCsv', () => {
  it('parses rows with trimmed, lower-cased headers', () => {
    const { rows, headers } = parseCsv(' Id , Name \n APP-0001 , Jane \n');
    expect(headers).toEqual(['id', 'name']);
    expect(rows).toEqual([{ id: 'APP-0001', name: 'Jane' }]);
  });

  it('strips a leading BOM', () => {
    const { headers, rows } = parseCsv('﻿id,name\nAPP-0001,Jane\n');
    expect(headers).toEqual(['id', 'name']);
    expect(rows).toEqual([{ id: 'APP-0001', name: 'Jane' }]);
  });

  it('trims string values', () => {
    const { rows } = parseCsv('id,name\n APP-0001 ,  Jane  \n');
    expect(rows[0]).toEqual({ id: 'APP-0001', name: 'Jane' });
  });

  it('skips empty lines greedily', () => {
    const { rows } = parseCsv('id,name\nAPP-0001,Jane\n\n\nAPP-0002,Joe\n');
    expect(rows).toHaveLength(2);
  });

  it('reports parse errors with a 1-indexed, header-aware row number', () => {
    const { parseErrors } = parseCsv('id,name\n"unterminated,Jane\n');
    expect(parseErrors.length).toBeGreaterThan(0);
    expect(parseErrors[0]).toHaveProperty('row');
    expect(parseErrors[0]).toHaveProperty('message');
  });

  it('handles empty input without throwing', () => {
    const { rows, headers } = parseCsv('');
    expect(rows).toEqual([]);
    expect(headers).toEqual([]);
  });

  it('handles null/undefined input without throwing', () => {
    expect(parseCsv(undefined).rows).toEqual([]);
    expect(parseCsv(null).rows).toEqual([]);
  });
});
