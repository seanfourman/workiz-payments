// Talks to the server: the session token, timeouts, readable errors, and loading payments.
import * as SecureStore from 'expo-secure-store'
import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import type { Payment, summarize } from '../../shared/validation'

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'https://workiz-payments.vercel.app'

// Kept in memory for requests and in the device keychain so the session survives a restart.
let token: string | null = null
let email = '' // shown on the Account tab
export const isLoggedIn = () => token !== null
export const userEmail = () => email
export async function loadSession() {
  token = await SecureStore.getItemAsync('token')
  email = (await SecureStore.getItemAsync('email')) ?? ''
}

async function setSession(value: string | null, user = '') {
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

/** Loads payments each time the screen comes into view, so Home updates right after a new payment. */
export function usePayments(query: Record<string, string>) {
  const [report, setReport] = useState<Report>()
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0) // "Try again" bumps it, which loads again
  const qs = Object.entries(query).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')
  useFocusEffect(
    useCallback(() => {
      let current = true // ignore answers to an older filter
      api<Report>(`/payments?${qs}`).then(
        r => {
          if (!current) return
          setReport(r)
          setError('')
        },
        e => {
          if (!current) return
          setReport(undefined) // never show old totals under a new filter
          setError(e.message)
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
