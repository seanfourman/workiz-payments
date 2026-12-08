// Talks to the server: the session token, timeouts, readable errors, and loading payments.
import * as SecureStore from 'expo-secure-store'
import { router, useFocusEffect } from 'expo-router'
import { useCallback, useReducer, useRef, useState } from 'react'
import { LayoutAnimation } from 'react-native'
import { summarize, type Payment } from '../../shared/validation'

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'https://workiz-payments.vercel.app'

// Kept in memory for requests and in the device keychain so the session survives a restart.
let token: string | null = null
let email = '' // shown on the Account tab
// The last answer to each payments query, shared by every screen: a screen opens with it and refreshes in the background.
const cache = new Map<string, Report>()
export const isLoggedIn = () => token !== null
export const userEmail = () => email
export async function loadSession() {
  token = await SecureStore.getItemAsync('token')
  email = (await SecureStore.getItemAsync('email')) ?? ''
}

async function setSession(value: string | null, user = '') {
  cache.clear() // a new session never sees the last one's payments
  token = value
  email = user
  await (value ? SecureStore.setItemAsync('token', value) : SecureStore.deleteItemAsync('token'))
  await (user ? SecureStore.setItemAsync('email', user) : SecureStore.deleteItemAsync('email'))
}

type Options = { method?: string; body?: object; headers?: Record<string, string> }

/** fetch with the token and a 15 s timeout. Errors carry the server's message. */
export async function api<T>(path: string, { method = 'GET', body, headers }: Options = {}): Promise<T> {
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), 15_000)
  let res: Response
  try {
    res = await fetch(API_URL + path, {
      method,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}`, ...headers },
      body: body && JSON.stringify(body),
      signal: abort.signal,
    })
  } catch {
    throw new Error('No answer from the server. Check your connection and retry.')
  } finally {
    clearTimeout(timer)
  }
  if (res.status === 401 && token) {
    await setSession(null)
    router.replace('/login')
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null)
  if (!res.ok) throw new Error(data?.error ?? 'Something went wrong. Please retry.')
  return data
}

export async function login(email: string, password: string) {
  const { token } = await api<{ token: string }>('/login', { method: 'POST', body: { email, password } })
  await setSession(token, email)
}

export async function logout() {
  await api('/logout', { method: 'POST' }).catch(() => {}) // the session ends on this phone even when offline
  await setSession(null)
}

/** Midnight, `daysAgo` days back, in the phone's time zone, as ms. */
export function dayStart(daysAgo: number) {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d.setDate(d.getDate() - daysAgo)
}

export type Report = { payments: Payment[]; totals: ReturnType<typeof summarize> }

/** After Charge: puts the payment the server confirmed at the top of the unfiltered list, so Home shows it the moment the form closes. */
export function addPayment(payment: Payment) {
  const all = cache.get('') // the query with no filters, used by Home and Account
  if (!all) return
  const payments = [payment, ...all.payments.filter(p => p.id !== payment.id)] // a retry can return a payment already listed
  cache.set('', { payments, totals: summarize(payments) })
}

/** Payments for a query: the cached answer at once, then the server's answer each time the screen comes into view. */
export function usePayments(query: Record<string, string>) {
  const qs = Object.entries(query).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')
  const report = cache.get(qs)
  const drawn = useRef(report) // what the screen shows right now
  drawn.current = report
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0) // "Try again" bumps it, which loads again
  useFocusEffect(
    useCallback(() => {
      let current = true // ignore answers to an older filter
      // Redraws only on a real change, animated: new rows fade in and the rest slide down instead of the list jumping.
      const show = (next: Report | undefined) => {
        if (JSON.stringify(next) === JSON.stringify(drawn.current)) return
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut)
        redraw()
      }
      show(cache.get(qs)) // another screen or a new payment may have changed it while this screen was hidden
      api<Report>(`/payments?${qs}`).then(
        r => {
          if (!current) return
          cache.set(qs, r)
          setError('')
          show(r)
        },
        e => {
          if (!current) return
          cache.delete(qs) // show the error, never numbers that may be out of date
          setError(e.message)
          redraw()
        },
      )
      return () => {
        current = false
      }
    }, [qs, attempt]),
  )
  const reload = () => {
    setError('') // show the spinner while it loads again
    setAttempt(attempt + 1)
  }
  return { report, error, reload }
}
