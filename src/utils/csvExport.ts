const FORMULA_INJECTION_PREFIXES = /^[=+\-@\t\r]/

/**
 * Neutralize spreadsheet formula injection (Excel / LibreOffice / Google Sheets)
 * and apply RFC 4180 CSV escaping.
 */
export function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '')
  const safe = FORMULA_INJECTION_PREFIXES.test(raw.trimStart()) ? `'${raw}` : raw

  if (/[",\r\n;]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`
  }
  return safe
}

export function buildCsvRow(cells: unknown[]): string {
  return cells.map(escapeCsvCell).join(',')
}

export function buildUtf8BomCsv(rows: unknown[][]): string {
  return '\uFEFF' + rows.map(buildCsvRow).join('\r\n')
}
