import Ionicons from '@expo/vector-icons/Ionicons'
import { router } from 'expo-router'
import { useState } from 'react'
import { Alert, ScrollView, Text, TextInput, View } from 'react-native'
import { cardBrand, toCents, validatePayment, type Method, type Payment, type PaymentInput } from '../../../shared/validation'
import { addPayment, api } from '../api'
import { scanCard, scanCheck } from '../ocr'
import { Scanner } from '../Scanner'
import { Banner, Button, Field, Segmented, colors, money, s } from '../ui'

const digits = (text: string) => text.replace(/\D/g, '')
const formatCard = (text: string) => digits(text).slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 ')
const formatExpiry = (text: string) => digits(text).slice(0, 4).replace(/^(\d\d)(\d)/, '$1/$2')
const newKey = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10)

const outcome = {
  approved: 'Payment approved.',
  pending: 'Check received. It stays pending until it clears.',
  declined: 'The card was declined. Try another card.',
}

export default function Pay() {
  const [amount, setAmount] = useState('')
  const [customer, setCustomer] = useState('')
  const [method, setMethod] = useState<Method>('card')
  const [card, setCard] = useState({ number: '', expiry: '', cvv: '' })
  const [check, setCheck] = useState<PaymentInput['check']>()
  const [scanning, setScanning] = useState<Method>()
  const [tried, setTried] = useState(false)
  const [sending, setSending] = useState(false)
  const [failure, setFailure] = useState('')
  // One key per payment screen: every retry reuses it, so the server charges at most once.
  const [key] = useState(newKey)

  const input: PaymentInput = {
    amountCents: toCents(amount.replace(',', '.')) ?? 0,
    customer,
    method,
    ...(method === 'card' ? { card: { ...card, number: digits(card.number) } } : { check }),
  }
  const brand = cardBrand(input.card?.number ?? '')
  // Errors show after the first tap on Charge, then update live as fields are fixed.
  const errors = tried ? validatePayment(input) : {}

  async function pay() {
    setTried(true)
    if (Object.keys(validatePayment(input)).length) return

    setSending(true)
    setFailure('')
    try {
      const payment = await api<Payment>('/payments', { method: 'POST', body: input, headers: { 'idempotency-key': key } })
      addPayment(payment)
      Alert.alert(`${money(payment.amountCents)} from ${payment.customer}`, outcome[payment.status])
      router.back()
    } catch (e) {
      setFailure((e as Error).message)
    } finally {
      setSending(false)
    }
  }

  return (
    <ScrollView contentContainerStyle={s.screen} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
      <View style={s.card}>
        <View style={{ alignItems: 'center', gap: 4 }}>
          <Text style={s.label}>Amount</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={[s.money, !amount && { color: colors.secondary }]}>$</Text>
          <TextInput
            value={amount}
            onChangeText={setAmount}
            placeholder="0.00"
            placeholderTextColor={colors.secondary}
            keyboardType="decimal-pad"
            autoFocus
            accessibilityLabel="Amount in dollars"
            style={[s.money, { minWidth: 110, padding: 0 }]}
          />
        </View>
          {!!errors.amount && <Text style={s.error}>{errors.amount}</Text>}
        </View>
        <Field label="Customer" icon="person-outline" value={customer} onChangeText={setCustomer} error={errors.customer} placeholder="Full name" autoCapitalize="words" />
      </View>

      <Segmented options={[['card', 'Credit card', 'card-outline'], ['check', 'Check', 'document-text-outline']]} value={method} onChange={setMethod} />

      {method === 'card' ? (
        <View style={s.card}>
          <Button title="Scan card" icon="scan-outline" tonal onPress={() => setScanning('card')} />
          <Field label={`Card number${brand ? ` · ${brand.name}` : ''}`} icon="card-outline" value={card.number} onChangeText={t => setCard({ ...card, number: formatCard(t) })} error={errors.number} keyboardType="number-pad" placeholder="1234 5678 9012 3456" />
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Field label="Expiry" value={card.expiry} onChangeText={t => setCard({ ...card, expiry: formatExpiry(t) })} error={errors.expiry} keyboardType="number-pad" placeholder="MM/YY" />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="CVV" value={card.cvv} onChangeText={t => setCard({ ...card, cvv: digits(t).slice(0, 4) })} error={errors.cvv} keyboardType="number-pad" placeholder={brand?.cvv === 4 ? '1234' : '123'} secureTextEntry />
            </View>
          </View>
        </View>
      ) : check ? (
        <View style={s.card}>
          <Detail label="Routing" value={check.routing} error={errors.routing} />
          <Detail label="Account" value={check.account} error={errors.account} />
          <Detail label="Check number" value={check.checkNumber} error={errors.checkNumber} />
          <Button title="Scan again" icon="scan-outline" tonal onPress={() => setScanning('check')} />
        </View>
      ) : (
        <View style={[s.card, { alignItems: 'center' }, !!errors.routing && { borderColor: colors.error }]}>
          <View style={s.iconCircle}>
            <Ionicons name="camera-outline" size={28} color={colors.slate} />
          </View>
          <Text style={[s.small, { textAlign: 'center' }]}>Checks are scanned, not typed: we read the routing, account and check numbers.</Text>
          <Button title="Scan check" icon="scan-outline" tonal onPress={() => setScanning('check')} />
          {!!errors.routing && <Text style={s.error}>Scan the check first</Text>}
        </View>
      )}

      {!!failure && <Banner message={failure} />}
      <Button title={failure ? 'Retry' : input.amountCents ? `Charge ${money(input.amountCents)}` : 'Charge'} icon={failure ? 'refresh' : 'lock-closed'} busy={sending} onPress={pay} />
      {/* An iOS sheet only closes with a swipe down, so give it a visible way out. In the form, not the header: on iPhone Duo the header strip never took a tap. */}
      <Button title="Cancel" tonal disabled={sending} onPress={() => router.back()} />

      {scanning === 'card' && (
        <Scanner title="Fit the card inside the frame" aspectRatio={1.586} read={scanCard} onClose={() => setScanning(undefined)}
          onResult={r => { setCard({ ...card, number: formatCard(r.number), expiry: r.expiry }); setScanning(undefined) }} />
      )}
      {scanning === 'check' && (
        <Scanner title="Fit the whole check inside the frame" aspectRatio={2.3} read={scanCheck} onClose={() => setScanning(undefined)}
          onResult={r => { setCheck(r); setScanning(undefined) }} />
      )}
    </ScrollView>
  )
}

const Detail = ({ label, value, error }: { label: string; value: string; error?: string }) => (
  <View style={{ gap: 2 }}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
      <Text style={s.label}>{label}</Text>
      <Text style={[s.rowTitle, { fontVariant: ['tabular-nums'] }]}>{value}</Text>
    </View>
    {!!error && <Text style={s.error}>{error}</Text>}
  </View>
)
