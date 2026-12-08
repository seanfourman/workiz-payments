# Workiz Payments

A mobile app field technicians use to collect payments on the job, and the API behind it.

- **App:** Expo (React Native + TypeScript), runs in Expo Go on iOS and Android.
- **API:** Node.js + Express + TypeScript on Vercel, storing data in Upstash Redis.
- **Live API:** https://workiz-payments.vercel.app (the app uses it by default)
- **Android APK:** https://github.com/seanfourman/workiz-payments/releases/latest/download/workiz-payments.apk (EAS preview build, uses the live API)
- **Video:** https://www.youtube.com/watch?v=jgwdH-Dv5-I (2:59, the full flow on Android)

Log in with `tech@workiz.com` / `Workiz123!`.

## Architecture

```
app/      Expo app: screens, camera, secure token storage
server/   Express API (the Vercel project root), Redis via REDIS_URL
shared/   validation rules and types, imported by both by relative path
```

The app and the server import the same `shared/validation.ts`, so a field is checked by exactly the same rules on the phone (instant feedback) and on the server (the real gate). Metro bundles it through `app/metro.config.js`, and the server's `tsconfig.json` includes it.

| Screen | File | What it does |
|---|---|---|
| Login | `app/src/app/login.tsx` | Sends the credentials, stores the returned token |
| Home | `app/src/app/(tabs)/index.tsx` | Today's total, the card/check split, statuses, the latest 5 payments |
| Reports | `app/src/app/(tabs)/reports.tsx` | Filters by date range, method and status; totals from the server |
| Account | `app/src/app/(tabs)/account.tsx` | Who is signed in, their all-time numbers, and Log out |
| New payment | `app/src/app/pay.tsx` | Amount, then customer, then card (scan or type) or check (scan) |
| Scanner | `app/src/Scanner.tsx` | Full-screen camera; passes the photo to the OCR |

`app/src/api.ts` is the only file that talks to the server. `app/src/ui.tsx` holds the theme and the shared building blocks.

### API

All routes except `/login` and `/health` need `Authorization: Bearer <token>`.

| Route | Purpose |
|---|---|
| `POST /login` | Checks the credentials, returns a random session token |
| `POST /logout` | Deletes the session |
| `POST /payments` | Validates and saves a payment. Needs an `Idempotency-Key` header |
| `GET /payments?from&to&method&status` | Payments newest first, plus totals over the whole filtered set |
| `GET /health` | Redis `PING`; a daily Vercel cron calls it so the free database never goes idle |

Errors are JSON `{ "error": "..." }`: 400 for invalid fields (with a `fields` map), 401 for a missing or expired session, 409 while the same payment is still processing, 503 for the simulated processor failures.

### Redis keys

| Key | Holds | Expires |
|---|---|---|
| `payment:<id>` | One payment as JSON | Never |
| `payments` | Sorted set of payment ids, scored by creation time | Never |
| `session:<token>` | The logged-in email | 30 days |
| `idempotency:<key>` | `pending`, then the saved payment | 60 s while pending, then 1 day |

## Data flow

**Login.** The server checks the credentials and stores a random token in Redis with a 30-day expiry. The app keeps the token in `expo-secure-store` (the device keychain), so the session survives a restart, and sends it on every request. Any 401 clears it and returns to the login screen. Logout deletes it on both sides.

**Taking a payment.** The pay screen creates one Idempotency-Key when it opens and reuses it for every retry, so a payment is saved at most once however many times the technician taps Retry:

```mermaid
sequenceDiagram
  participant App
  participant API
  participant Redis
  App->>API: POST /payments + Idempotency-Key
  API->>API: validate every field (shared rules)
  API->>Redis: SET idempotency:key pending NX EX 60
  alt key already claimed
    API-->>App: 409 still processing, or the stored payment
  else first attempt
    API->>API: simulated processor (slow, fails 15% of the time)
    alt processor failed
      API->>Redis: DEL idempotency:key (nothing saved, a retry runs again)
      API-->>App: 503
    else
      API->>Redis: MULTI: payment, time index, stored result
      API-->>App: 201 payment (or a simulated 503 after saving)
    end
  end
```

The simulated failure *after* saving is on purpose: the app shows Retry, sends the same key, and gets back the payment that was already saved, never a second one. Pay is disabled while a request is in flight, and every request times out after 15 seconds.

**Home, Reports and Account.** `usePayments` in `app/src/api.ts` keeps the last answer to each query in one cache shared by all screens. A screen opens with the cached answer and asks `GET /payments` again each time it comes into view (or when the technician taps Try again after a failed load); a payment row fades in the first time it appears, so only new payments animate (`Animated`; `LayoutAnimation` crashed the app on iOS under the new architecture). After Charge, the pay screen puts the payment the server returned at the top of the cached list, so Home shows it the moment the form closes, without waiting for another request. A failed load drops that query's cache and shows the error, never numbers that may be out of date. Reports turns the date range (in the phone's time zone; the end date counts in full), method and status into the query string; the server filters and computes the totals.

## Validation

All in `shared/validation.ts`, run on both sides:

- **Amount:** more than $0, at most $10,000, at most 2 decimals; kept as integer cents.
- **Customer:** required, up to 100 characters.
- **Card:** Luhn checksum; length per brand (Visa 13/16/19, Mastercard 16, Amex 15, Discover 16/19); expiry valid through the end of its month; CVV 3 digits, 4 for Amex.
- **Check:** routing number of 9 digits with a Federal Reserve prefix and the ABA 3-7-1 checksum; account 4-17 digits; check number 1-10 digits.

## Card data

The full card number and the CVV are sent once, over HTTPS, so the server can validate them, and are never stored or logged on either side. The phone holds them only in the pay screen's memory; the server stores only brand, last 4 digits and expiry (and only the last 4 digits of a check's account number). Request bodies are never logged. Card photos stay in memory and are never written to the phone's storage.

## Running it

Needs Node 24 (the tests run TypeScript directly with `node --test`).

**Server**

```bash
cd server
npm install
echo "REDIS_URL=rediss://..." > .env   # your Upstash Redis URL
npm run dev                            # http://localhost:3000
```

**App**

```bash
cd app
npm install
npx expo start                         # scan the QR code with Expo Go
```

The app uses the live API by default. To use a local server, start Expo with `EXPO_PUBLIC_API_URL=http://<your-computer's-LAN-IP>:3000`.

To build the APK yourself: `cd app && npx eas-cli@latest build -p android --profile preview` (the profile is in `app/eas.json`).

**Tests**

```bash
cd server
npm test                                                        # validators and report totals
API_URL=https://workiz-payments.vercel.app npm run test:api     # same key twice gives one payment
```

## Known limits

- **OCR is a mock.** `scanCard` and `scanCheck` in `app/src/ocr.ts` take the real camera photo but return fixed test values, because on-device text recognition needs native code that Expo Go can't load. To make it real: move to a development build, keep both signatures, and read the photo with ML Kit text recognition inside them. No screen changes.
- **The processor is simulated.** Random latency, a 15% failure before saving, a 10% failure after saving, and 10% of cards declined. Checks stay `pending`; nothing clears them.
- **One fake account.** The login is hard-coded and every session sees the same payments.
- **Home loads every payment** to show the latest five. Fine for hundreds; add a limit on the server once there are thousands.
- **Reports draws every row at once.** Switch to a `FlatList` once a report can hold hundreds of payments.
- **Idempotency keys are global**, not scoped per user; with one account that makes no difference.
