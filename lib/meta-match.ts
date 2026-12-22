/**
 * Customer field normalization shared by the browser Meta Pixel (advanced
 * matching) and the server Conversions API. The browser pixel hashes these
 * values itself; the server hashes them with SHA-256. Both sides must
 * normalize identically or the two events will not match the same person.
 */

/**
 * Existing site conversion rate for reported ad values: 1 USD = 250 DZD.
 * Meta Ads reports in USD for this account, so pixel and CAPI values stay in
 * USD instead of DZD.
 */
export const META_DZD_PER_USD = 250

export function toMetaUsd(amountDzd: number): number {
  return Math.round((amountDzd / META_DZD_PER_USD) * 100) / 100
}

export function normalizeMetaEmail(email: string): string | undefined {
  const normalized = email.trim().toLowerCase()
  return normalized || undefined
}

export function normalizeMetaPhone(phone: string): string | undefined {
  let digits = phone.replace(/\D/g, "")
  if (!digits) return undefined
  // Store numbers in country-coded form; local Algerian numbers start with 0.
  if (digits.startsWith("00")) digits = digits.slice(2)
  else if (digits.startsWith("0")) digits = `213${digits.slice(1)}`
  return digits || undefined
}

export function normalizeMetaName(fullName: string): { fn?: string; ln?: string } {
  const parts = fullName
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return {}
  if (parts.length === 1) return { fn: parts[0] }
  return { fn: parts[0], ln: parts[parts.length - 1] }
}
