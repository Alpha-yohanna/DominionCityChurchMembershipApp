/**
 * Excel-compatible CSV (UTF-8 with BOM, CRLF line endings).
 * Cells starting with = + - @ (or tab/CR) are prefixed with an apostrophe to
 * prevent spreadsheet formula injection ("CSV injection") when opened in Excel.
 */
export function csvCell(value: unknown): string {
  let s = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  const lines = [headers, ...rows].map((r) => r.map(csvCell).join(","));
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
