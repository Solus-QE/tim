/**
 * CSV field escaping shared by the admin export routes.
 *
 * Two defenses in one place:
 *   1. Formula defanging — a user-supplied cell starting with =, +, -, @,
 *      tab or CR could otherwise execute as a formula when the downloading
 *      admin opens the CSV in Excel/Google Sheets.
 *   2. RFC 4180 quoting — commas, quotes and newlines in a field must not
 *      break the row structure.
 */

// Characters Excel/Google Sheets interpret as the start of a formula. A user
// who registers with `source=@SUM(...)` could otherwise exfiltrate the
// downloading admin's data the moment they open the CSV.
export const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export function escapeCsvField(value: string | null | undefined): string {
  if (value == null) return '';

  let v = value;
  // Defang formula-like cells by prefixing with a single quote, which spreadsheet
  // apps treat as a literal-text marker that is not part of the rendered value.
  // The prefix is invisible in Excel/Sheets but visible in plain-text tooling,
  // an acceptable trade-off for "this cell can never be a formula."
  if (FORMULA_PREFIX.test(v)) {
    v = `'${v}`;
  }

  // RFC 4180: quote fields containing commas, quotes, or newlines; double-quote any embedded quotes.
  if (/[",\r\n]/.test(v)) {
    return `"${v.replace(/"/g, '""')}"`;
  }
  return v;
}
