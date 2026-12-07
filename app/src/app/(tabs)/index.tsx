import Ionicons from '@expo/vector-icons/Ionicons'
import { router } from 'expo-router'
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Svg, { Circle } from 'react-native-svg'
import { sum, summarize } from '../../../../shared/validation'
import { dayStart, logout, usePayments } from '../../api'
import { Loading, PaymentRow, colors, money, s, statusDot } from '../../ui'

const R = 47 // the donut's radius: an 18-wide ring inside a 112 box
const AROUND = 2 * Math.PI * R

function confirmLogout() {
  Alert.alert('Log out?', undefined, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Log out', style: 'destructive', onPress: () => logout().then(() => router.replace('/login')) },
  ])
}

export default function Home() {
  // shortcut: loads every payment to show the latest ones; add a server-side limit once there are thousands.
  const { report, error, reload } = usePayments({})
  if (!report) return <Loading error={error} onRetry={reload} />

  const today = report.payments.filter(p => p.createdAt >= dayStart(0))
  const statuses = summarize(today)
  const taken = today.filter(p => p.status !== 'declined') // money actually taken in: approved cards and checks waiting to clear
  const total = sum(taken)
  const card = sum(taken.filter(p => p.method === 'card'))
  const check = sum(taken.filter(p => p.method === 'check'))
  const cardShare = total.cents ? card.cents / total.cents : 0

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 96 }}>
      <View style={{ flexDirection: 'row', backgroundColor: colors.slate, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 60 }}>
        {/* Slate above the band, so pulling down past the top on iOS shows slate, not the grey background. */}
        <View style={{ position: 'absolute', left: 0, right: 0, top: -1000, height: 1000, backgroundColor: colors.slate }} />
        <View style={{ flex: 1 }}>
          <Text style={[s.label, { color: colors.onSlate }]}>Collected today</Text>
          <Text style={[s.money, { color: 'white' }]}>{money(total.cents)}</Text>
          <Text style={[s.body, { color: 'white' }]}>
            {total.count} {total.count === 1 ? 'payment' : 'payments'}
            {total.count > 0 && ` · ${money(Math.round(total.cents / total.count))} average`}
          </Text>
        </View>
        {/* In the screen, not the header: on iPhone a button in the tab header never got the tap. */}
        <Pressable onPress={confirmLogout} accessibilityRole="button" accessibilityLabel="Log out" style={({ pressed }) => [{ width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.6 }]}>
          <Ionicons name="log-out-outline" size={22} color="white" />
        </Pressable>
      </View>

      <View style={[s.card, { marginHorizontal: 16, marginTop: -44 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 20 }}>
          {/* The sized View keeps the layout right: on Android the Svg view misreports its width. */}
          <View style={{ width: 112, height: 112 }}>
            <Svg width={112} height={112}>
              <Circle cx={56} cy={56} r={R} strokeWidth={18} fill="none" stroke={total.cents ? colors.slate : colors.fill} />
              <Circle cx={56} cy={56} r={R} strokeWidth={18} fill="none" stroke={colors.yellow} strokeDasharray={`${AROUND * cardShare} ${AROUND}`} rotation={-90} origin="56, 56" />
            </Svg>
          </View>
          <View style={{ flex: 1 }}>
            <Legend color={colors.yellow} label={`Card · ${card.count}`} cents={card.cents} />
            <View style={{ height: 1, backgroundColor: colors.border }} />
            <Legend color={colors.slate} label={`Check · ${check.count}`} cents={check.cents} />
          </View>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }}>
          {(['approved', 'pending', 'declined'] as const).map(key => (
            <View key={key} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {/* A zero stays grey, so a declined payment only stands out when there is one. */}
              <View style={[s.dot, { backgroundColor: statuses[key].count ? statusDot[key] : colors.inputBorder }]} />
              <Text style={s.label}>{statuses[key].count} {key}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={{ padding: 16, gap: 8 }}>
        <Text style={s.title}>Latest payments</Text>
        {report.payments.length === 0 && (
          <View style={[s.card, { alignItems: 'center' }]}>
            <View style={s.iconCircle}>
              <Ionicons name="receipt-outline" size={28} color={colors.slate} />
            </View>
            <Text style={s.rowTitle}>No payments yet</Text>
            <Text style={s.small}>Tap + to take your first payment.</Text>
          </View>
        )}
        {report.payments.length > 0 && (
          <View style={s.list}>
            {report.payments.slice(0, 5).map(p => (
              <PaymentRow key={p.id} payment={p} />
            ))}
          </View>
        )}
      </View>
    </ScrollView>
  )
}

const Legend = ({ color, label, cents }: { color: string; label: string; cents: number }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12 }}>
    <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color }} />
    <Text style={[s.label, { flex: 1 }]}>{label}</Text>
    <Text style={[s.title, { fontVariant: ['tabular-nums'] }]}>{money(cents)}</Text>
  </View>
)
