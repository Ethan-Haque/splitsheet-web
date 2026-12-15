import { toCents } from '@/lib/allocate'

/** What the API read off a receipt photo (POST /receipts/scan). A draft, never saved as is. */
export type ScannedReceipt = {
  /** First text row of the receipt, usually the merchant. */
  merchant: string | null
  lines: { name: string; amount: number }[]
  tax: number
  tip: number
  /** The receipt's own printed total, when one was found. */
  total: number | null
}

/** The Items form's fields, as strings, filled from a scan. */
export type ScanDraft = {
  lines: { name: string; amount: string; people: string[] }[]
  tax: string
  tip: string
}

/**
 * Turns a scan into Items form fields. Every line starts with nobody on it:
 * the user taps who had what, and the form won't save until each line has
 * someone, so nobody gets charged for a line by accident.
 */
export function scanToDraft(scan: ScannedReceipt): ScanDraft {
  return {
    lines: scan.lines.map((l) => ({ name: l.name, amount: l.amount.toFixed(2), people: [] })),
    tax: scan.tax > 0 ? scan.tax.toFixed(2) : '',
    tip: scan.tip > 0 ? scan.tip.toFixed(2) : '',
  }
}

/**
 * Compares what the form's lines, tax and tip add up to with the total
 * printed on the receipt, in whole cents. Null when the receipt showed no
 * total or the two agree; otherwise both amounts, for a warning.
 */
export function totalMismatch(
  itemizedTotal: number,
  receiptTotal: number | null,
): { itemized: number; receipt: number } | null {
  if (receiptTotal === null || !Number.isFinite(itemizedTotal)) return null
  if (toCents(itemizedTotal) === toCents(receiptTotal)) return null
  return { itemized: itemizedTotal, receipt: receiptTotal }
}
