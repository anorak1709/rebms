/**
 * FR-13 asks for export to PDF/Excel.
 *
 * CSV is what Excel opens, and it is a few lines rather than a spreadsheet
 * library; PDF is the browser's print dialogue on the rendered report, the same
 * approach the agreement uses. Swap in exceljs only when a report needs
 * formulas or multiple sheets.
 */
export function toCsv(rows: readonly Record<string, unknown>[]): string {
  if (rows.length === 0) return '';
  const headers = Object.keys(rows[0]!);
  return [
    headers.map(escapeField).join(','),
    ...rows.map((row) => headers.map((header) => escapeField(row[header])).join(',')),
  ].join('\n');
}

/**
 * A field containing a comma, a quote or a newline must be quoted, and inner
 * quotes doubled. This is the part of CSV that everyone gets wrong once.
 */
export function escapeField(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
