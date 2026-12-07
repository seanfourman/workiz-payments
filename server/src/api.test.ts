// Runs against a live API: `npm run dev` first, or set API_URL to the deployed server.
import { test } from 'node:test'
import assert from 'node:assert/strict'

const API = process.env.API_URL ?? 'http://localhost:3000'

test('retrying with the same Idempotency-Key creates exactly one payment', async () => {
  const login = await fetch(`${API}/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'tech@workiz.com', password: 'Workiz123!' }),
  })
  const { token } = await login.json()
  const key = `test-${Date.now()}`
  const customer = `Retry test ${key}`
  const pay = () =>
    fetch(`${API}/payments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}`, 'idempotency-key': key },
      body: JSON.stringify({ amountCents: 4200, customer, method: 'check', check: { routing: '021000021', account: '123456789', checkNumber: '1001' } }),
    })

  let first: Response | undefined
  for (let i = 0; i < 10 && first?.status !== 201; i++) first = await pay() // the server fails on purpose sometimes
  assert.equal(first?.status, 201)
  const again = await pay()
  assert.equal(again.status, 201)
  assert.equal((await again.json()).id, (await first!.json()).id)

  const list = await (await fetch(`${API}/payments`, { headers: { authorization: `Bearer ${token}` } })).json()
  assert.equal(list.payments.filter((p: { customer: string }) => p.customer === customer).length, 1)
})
