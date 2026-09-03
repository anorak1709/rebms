import { describe, expect, it } from 'vitest';
import { escapeField, toCsv } from './csv';

describe('escapeField', () => {
  it('leaves a plain value alone', () => {
    expect(escapeField('Kothrud')).toBe('Kothrud');
  });

  it('quotes a value containing a comma', () => {
    expect(escapeField('Pune, MH')).toBe('"Pune, MH"');
  });

  it('doubles inner quotes', () => {
    expect(escapeField('Smith "Sons"')).toBe('"Smith ""Sons"""');
  });

  it('quotes newlines, so one row stays one row', () => {
    expect(escapeField('line1\nline2')).toBe('"line1\nline2"');
    expect(escapeField('line1\r\nline2')).toBe('"line1\r\nline2"');
  });

  it('renders null and undefined as empty, not as the words', () => {
    expect(escapeField(null)).toBe('');
    expect(escapeField(undefined)).toBe('');
  });

  it('renders numbers and booleans plainly', () => {
    expect(escapeField(0)).toBe('0');
    expect(escapeField(false)).toBe('false');
  });
});

describe('toCsv', () => {
  it('writes a header row from the first record', () => {
    expect(toCsv([{ a: 1, b: 2 }])).toBe('a,b\n1,2');
  });

  it('writes one line per row', () => {
    expect(toCsv([{ a: 1 }, { a: 2 }])).toBe('a\n1\n2');
  });

  it('returns nothing for no rows', () => {
    expect(toCsv([])).toBe('');
  });

  it('escapes header names too', () => {
    expect(toCsv([{ 'a,b': 1 }])).toBe('"a,b"\n1');
  });

  it('survives a value that would otherwise break the row structure', () => {
    const csv = toCsv([{ name: 'Flat 402, "B" wing', city: 'Pune' }]);
    expect(csv).toBe('name,city\n"Flat 402, ""B"" wing",Pune');
    // One header line plus one data line — the comma did not create a column.
    expect(csv.split('\n')).toHaveLength(2);
  });
});
