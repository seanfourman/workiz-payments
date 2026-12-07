// Payment rules shared by the app (instant feedback) and the server (the real gate).

export type Method = 'card' | 'check'
export type Status = 'approved' | 'pending' | 'declined'

export type PaymentInput = {
  amountCents: number
  customer: string
  method: Method
  card?: { number: string; expiry: string; cvv: string }
  check?: { routing: string; account: string; checkNumber: string }
}

export type Payment = {
  id: string
  amountCents: number
  customer: string
  method: Method
  status: Status
  createdAt: number
  card?: { brand: string; last4: string; expiry: string }
  check?: { routing: string; accountLast4: string; checkNumber: string }
}

const MAX_CENTS = 1_000_000 // $10,000 per payment

const BRANDS = [
  { name: 'Amex', prefix: /^3[47]/, lengths: [15], cvv: 4 },
  { name: 'Visa', prefix: /^4/, lengths: [13, 16, 19], cvv: 3 },
  { name: 'Mastercard', prefix: /^(5[1-5]|222[1-9]|22[3-9]\d|2[3-6]\d\d|27[01]\d|2720)/, lengths: [16], cvv: 3 },
  { name: 'Discover', prefix: /^(6011|64[4-9]|65)/, lengths: [16, 19], cvv: 3 },
]

export const cardBrand = (number: string) => BRANDS.find(b => b.prefix.test(number))

/** "12.50" -> 1250, or null unless it's a positive amount with at most 2 decimals. */
export function toCents(text: string): number | null {
  if (!/^\d+(\.\d{1,2})?$/.test(text.trim())) return null
  return Math.round(Number(text) * 100)
}

function luhn(digits: string) {
  let sum = 0
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i])
    if (i % 2) d = d * 2 > 9 ? d * 2 - 9 : d * 2
    sum += d
  }
  return sum % 10 === 0
}

/** MM/YY, valid through the last day of its month, at most 20 years ahead. */
function expiryOk(expiry: string, now = new Date()) {
  const m = /^(0[1-9]|1[0-2])\/(\d\d)$/.exec(expiry)
  if (!m) return false
  const year = 2000 + Number(m[2])
  return new Date(year, Number(m[1]), 1) > now && year <= now.getFullYear() + 20
}

/** ABA routing number: a Federal Reserve prefix, then the 3-7-1 checksum. */
function routingOk(routing: string) {
  if (!/^(0\d|1[0-2]|2[1-9]|3[0-2]|6[1-9]|7[0-2]|80)\d{7}$/.test(routing)) return false
  const d = [...routing].map(Number)
  return (3 * (d[0] + d[3] + d[6]) + 7 * (d[1] + d[4] + d[7]) + d[2] + d[5] + d[8]) % 10 === 0
}

// The server gets untrusted JSON, so every field may be missing or the wrong type.
const str = (v: unknown) => (typeof v === 'string' ? v : '')

/** Returns an error message per invalid field; an empty object means valid. */
export function validatePayment(p: PaymentInput): Record<string, string> {
  const errors: Record<string, string> = {}
  if (!Number.isInteger(p.amountCents) || p.amountCents <= 0 || p.amountCents > MAX_CENTS)
    errors.amount = 'Enter an amount from $0.01 to $10,000'
  const customer = str(p.customer).trim()
  if (!customer || customer.length > 100) errors.customer = 'Customer name is 1-100 characters'

  if (p.method === 'card') {
    const number = str(p.card?.number)
    const brand = cardBrand(number)
    if (!/^\d+$/.test(number) || !brand?.lengths.includes(number.length) || !luhn(number))
      errors.number = 'Card number is not valid'
    if (!expiryOk(str(p.card?.expiry))) errors.expiry = 'Use MM/YY, not expired'
    const cvvLength = brand?.cvv ?? 3
    if (!new RegExp(`^\\d{${cvvLength}}$`).test(str(p.card?.cvv))) errors.cvv = `CVV is ${cvvLength} digits`
  } else if (p.method === 'check') {
    if (!routingOk(str(p.check?.routing))) errors.routing = 'Routing number is not valid'
    if (!/^\d{4,17}$/.test(str(p.check?.account))) errors.account = 'Account number is 4-17 digits'
    if (!/^\d{1,10}$/.test(str(p.check?.checkNumber))) errors.checkNumber = 'Check number is 1-10 digits'
  } else errors.method = 'Choose card or check'

  return errors
}

export const sum = (list: Payment[]) => ({ count: list.length, cents: list.reduce((s, p) => s + p.amountCents, 0) })

/** Totals over a list of payments, overall and per status. */
export function summarize(payments: Payment[]) {
  return {
    all: sum(payments),
    approved: sum(payments.filter(p => p.status === 'approved')),
    pending: sum(payments.filter(p => p.status === 'pending')),
    declined: sum(payments.filter(p => p.status === 'declined')),
  }
}
