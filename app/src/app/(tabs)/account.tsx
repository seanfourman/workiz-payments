import Ionicons from '@expo/vector-icons/Ionicons'
import { router } from 'expo-router'
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { logout, userEmail, usePayments } from '../../api'
import { type IconName, Loading, colors, money, s } from '../../ui'

function confirmLogout() {
  Alert.alert('Log out?', undefined, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Log out', style: 'destructive', onPress: () => logout().then(() => router.replace('/login')) },
  ])
}

// A Workiz list row: outline icon, label, value on the right, hairline between rows.
function Row({ icon, label, value, first }: { icon: IconName; label: string; value: string; first?: boolean }) {
  return (
    <View style={[styles.row, !first && styles.divider]}>
      <Ionicons name={icon} size={22} color={colors.secondary} />
      <Text style={[s.body, { flex: 1 }]}>{label}</Text>
      <Text style={[s.rowTitle, { fontVariant: ['tabular-nums'] }]}>{value}</Text>
    </View>
  )
}

// Who is signed in, their all-time numbers, and the way out.
// Log out lives in the screen, not the header: on iPhone Duo the header's strip never passed a tap to a button.
export default function Account() {
  const { report, error, reload } = usePayments({})
  const email = userEmail()

  let rows = <Loading error={error} onRetry={reload} />
  if (report) {
    const { all, approved, pending } = report.totals
    const taken = { count: approved.count + pending.count, cents: approved.cents + pending.cents } // money actually taken in, like Home
    const first = report.payments.length ? Math.min(...report.payments.map(p => p.createdAt)) : 0
    rows = (
      <View style={[s.card, styles.list, { marginTop: -44 }]}>
        <Row first icon="calendar-outline" label="Collecting since" value={first ? new Date(first).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'No payments yet'} />
        <Row icon="receipt-outline" label="Payments" value={String(all.count)} />
        <Row icon="cash-outline" label="Collected" value={money(taken.cents)} />
        <Row icon="trending-up-outline" label="Average payment" value={money(taken.count ? Math.round(taken.cents / taken.count) : 0)} />
        <Row icon="checkmark-circle-outline" label="Approved" value={`${all.count ? Math.round((100 * approved.count) / all.count) : 0}%`} />
      </View>
    )
  }

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 96 }}>
      {/* Tall enough that the card starts below the status bar on the right on iPhone Duo, like Home. */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.slate, paddingHorizontal: 16, paddingTop: 24, paddingBottom: 72 }}>
        {/* Slate above the band, so pulling down past the top on iOS shows slate, not the grey background. */}
        <View style={{ position: 'absolute', left: 0, right: 0, top: -1000, height: 1000, backgroundColor: colors.slate }} />
        <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.yellow, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 24, fontWeight: '800', color: colors.text }}>{email[0]?.toUpperCase() ?? 'T'}</Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[s.title, { color: 'white' }]}>Field technician</Text>
          <Text style={[s.label, { color: colors.onSlate }]} numberOfLines={1}>{email}</Text>
        </View>
      </View>

      {rows}

      <Pressable onPress={confirmLogout} accessibilityRole="button" style={({ pressed }) => [s.card, styles.list, styles.row, { marginTop: 16 }, pressed && { opacity: 0.6 }]}>
        <Ionicons name="log-out-outline" size={22} color={colors.error} />
        <Text style={[s.rowTitle, { color: colors.error }]}>Log out</Text>
      </Pressable>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  list: { marginHorizontal: 16, paddingVertical: 0, gap: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
})
