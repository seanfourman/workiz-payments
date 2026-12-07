import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validatePayment, toCents, summarize, type PaymentInput, type Payment } from './validation.ts'

const card: PaymentInput = {
  amountCents: 1250, customer: 'Dana Levi', method: 'card',
  card: { number: '4242424242424242', expiry: '12/40', cvv: '123' },
}
const check: PaymentInput = {
  amountCents: 1250, customer: 'Dana Levi', method: 'check',
  check: { routing: '021000021', account: '123456789', checkNumber: '1001' },
}
const withCard = (c: Partial<PaymentInput['card']>) => ({ ...card, card: { ...card.card!, ...c } })
const withCheck = (c: Partial<PaymentInput['check']>) => ({ ...check, check: { ...check.check!, ...c } })
const now = new Date()
const thisMonth = `${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getFullYear() % 100).padStart(2, '0')}`

const cases: [string, PaymentInput, string[]][] = [
  ['valid card', card, []],
  ['valid check', check, []],
  ['zero amount', { ...card, amountCents: 0 }, ['amount']],
  ['fraction of a cent', { ...card, amountCents: 12.5 }, ['amount']],
  ['over $10,000', { ...card, amountCents: 1_000_001 }, ['amount']],
  ['blank customer', { ...card, customer: '   ' }, ['customer']],
  ['unknown method', { ...card, method: 'cash' as any }, ['method']],
  ['bad Luhn checksum', withCard({ number: '4242424242424241' }), ['number']],
  ['Visa with 13 digits', withCard({ number: '4222222222222' }), []],
  ['Amex needs a 4-digit CVV', withCard({ number: '378282246310005' }), ['cvv']],
  ['Amex with a 4-digit CVV', withCard({ number: '378282246310005', cvv: '1234' }), []],
  ['Mastercard 2-series', withCard({ number: '2223003122003222' }), []],
  ['Discover', withCard({ number: '6011111111111117' }), []],
  ['unknown brand', withCard({ number: '9111111111111111' }), ['number']],
  ['spaces in the number', withCard({ number: '4242 4242 4242 4242' }), ['number']],
  ['expired', withCard({ expiry: '01/20' }), ['expiry']],
  ['valid through this month', withCard({ expiry: thisMonth }), []],
  ['month 13', withCard({ expiry: '13/30' }), ['expiry']],
  ['more than 20 years ahead', withCard({ expiry: '12/99' }), ['expiry']],
  ['December, exactly 20 years ahead', withCard({ expiry: `12/${String((now.getFullYear() + 20) % 100).padStart(2, '0')}` }), []],
  ['bad routing checksum', withCheck({ routing: '021000022' }), ['routing']],
  ['routing prefix not a Federal Reserve district', withCheck({ routing: '130000006' }), ['routing']],
  ['account too short', withCheck({ account: '123' }), ['account']],
  ['letters in the check number', withCheck({ checkNumber: '10a' }), ['checkNumber']],
  ['wrong types from untrusted JSON',
    { amountCents: '12' as any, customer: 5 as any, method: 'card', card: { number: 4242 as any, expiry: null as any, cvv: undefined as any } },
    ['amount', 'customer', 'cvv', 'expiry', 'number']],
]
for (const [name, input, fields] of cases)
  test(`validatePayment: ${name}`, () => assert.deepEqual(Object.keys(validatePayment(input)).sort(), fields.sort()))

const amounts: [string, number | null][] = [
  ['12.50', 1250], ['12.5', 1250], ['12', 1200], ['0.29', 29], [' 7.10 ', 710],
  ['12.345', null], ['-5', null], ['1e3', null], ['abc', null], ['', null],
]
for (const [text, cents] of amounts) test(`toCents("${text}")`, () => assert.equal(toCents(text), cents))

test('summarize: totals overall and per status', () => {
  const p = (amountCents: number, status: Payment['status']) => ({ amountCents, status }) as Payment
  assert.deepEqual(summarize([p(1000, 'approved'), p(250, 'approved'), p(500, 'pending'), p(99, 'declined')]), {
    all: { count: 4, cents: 1849 },
    approved: { count: 2, cents: 1250 },
    pending: { count: 1, cents: 500 },
    declined: { count: 1, cents: 99 },
  })
})
