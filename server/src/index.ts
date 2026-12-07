import express, { type ErrorRequestHandler } from 'express'
import { Redis } from 'ioredis'
import { randomUUID } from 'node:crypto'
import { cardBrand, summarize, validatePayment, type Payment, type PaymentInput } from '../../shared/validation'

const redis = new Redis(process.env.REDIS_URL!) // module scope: warm serverless instances reuse the connection
const app = express()
app.use(express.json())

const DAY = 24 * 60 * 60
const httpError = (status: number, message: string) => Object.assign(new Error(message), { status })

// The brief asks for a realistic processor: slow, and sometimes failing.
async function simulateProcessor() {
  await new Promise(resolve => setTimeout(resolve, 300 + Math.random() * 1200))
  if (Math.random() < 0.15) throw httpError(503, 'Payment processor timed out. Please retry.')
}

app.get('/health', async (_req, res) => {
  res.json({ redis: await redis.ping() })
})

app.post('/login', async (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase()
  if (email !== 'tech@workiz.com' || req.body?.password !== 'Workiz123!') throw httpError(401, 'Wrong email or password')
  const token = randomUUID()
  await redis.set(`session:${token}`, email, 'EX', 30 * DAY)
  res.json({ token })
})

// Every route below needs a valid session token.
app.use(async (req, res, next) => {
  const token = req.get('authorization')?.replace(/^Bearer /, '') ?? ''
  if (!(await redis.exists(`session:${token}`))) throw httpError(401, 'Please log in again')
  res.locals.token = token
  next()
})

app.post('/logout', async (_req, res) => {
  await redis.del(`session:${res.locals.token}`)
  res.sendStatus(204)
})

app.post('/payments', async (req, res) => {
  const key = req.get('idempotency-key') ?? ''
  if (!/^[\w-]{8,64}$/.test(key)) throw httpError(400, 'Missing Idempotency-Key header')
  const input: PaymentInput = req.body ?? {}
  const fields = validatePayment(input)
  if (Object.keys(fields).length) return res.status(400).json({ error: 'Some fields are not valid', fields })

  // Claim the key first, so a retry of this payment can never charge twice.
  // "pending" expires fast: if we crash before saving, the app can retry a minute later.
  const idemKey = `idempotency:${key}`
  if (!(await redis.set(idemKey, 'pending', 'EX', 60, 'NX'))) {
    const first = await redis.get(idemKey)
    if (!first || first === 'pending') throw httpError(409, 'This payment is still processing')
    return res.status(201).json(JSON.parse(first))
  }
  try {
    await simulateProcessor()
  } catch (err) {
    await redis.del(idemKey) // nothing was saved, so the retry may run again
    throw err
  }

  // Only the part matching `method` was validated, so ignore the other one if it was sent.
  const { card, check } = input
  const isCard = input.method === 'card'
  const payment: Payment = {
    id: randomUUID(),
    amountCents: input.amountCents,
    customer: input.customer.trim(),
    method: input.method,
    status: !isCard ? 'pending' : Math.random() < 0.1 ? 'declined' : 'approved',
    createdAt: Date.now(),
    // Keep only what a receipt shows: never the full card number, the CVV or the full account number.
    ...(isCard
      ? { card: { brand: cardBrand(card!.number)!.name, last4: card!.number.slice(-4), expiry: card!.expiry } }
      : { check: { routing: check!.routing, accountLast4: check!.account.slice(-4), checkNumber: check!.checkNumber } }),
  }
  // One atomic write: the payment, its place in the time index, and the result for any retry.
  await redis
    .multi()
    .set(`payment:${payment.id}`, JSON.stringify(payment))
    .zadd('payments', payment.createdAt, payment.id)
    .set(idemKey, JSON.stringify(payment), 'EX', DAY)
    .exec()

  // Saved, but the reply "gets lost": the app retries with the same key and gets this same payment.
  if (Math.random() < 0.1) throw httpError(503, 'Connection lost. Please retry.')
  res.status(201).json(payment)
})

// Newest first. from/to are ms timestamps, both inclusive; the app sends local day boundaries.
app.get('/payments', async (req, res) => {
  const from = String(req.query.from ?? '-inf')
  const to = String(req.query.to ?? '+inf')
  if (![from, to].every(v => /^(\d+|[-+]inf)$/.test(v))) throw httpError(400, 'from and to must be timestamps in ms')
  const ids = await redis.zrevrangebyscore('payments', to, from)
  // filter(Boolean) skips an id whose payment was deleted by hand (JSON.parse(null) is null)
  const all: Payment[] = ids.length ? (await redis.mget(ids.map(id => `payment:${id}`))).map(json => JSON.parse(json!)).filter(Boolean) : []
  const { method, status } = req.query
  const payments = all.filter(p => (!method || p.method === method) && (!status || p.status === status))
  res.json({ payments, totals: summarize(payments) })
})

app.use(((err, _req, res, _next) => {
  if (!err.status) console.error(err) // unexpected only; request bodies are never logged
  res.status(err.status ?? 500).json({ error: err.status ? err.message : 'Something went wrong' })
}) as ErrorRequestHandler)

if (!process.env.VERCEL) app.listen(3000, () => console.log('API on http://localhost:3000'))
export default app
