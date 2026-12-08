import Ionicons from '@expo/vector-icons/Ionicons'
import DateTimePicker from '@react-native-community/datetimepicker'
import { useState } from 'react'
import { Platform, Pressable, ScrollView, Text, View } from 'react-native'
import type { Method, Status } from '../../../../shared/validation'
import { dayStart, usePayments, type Report } from '../../api'
import { Loading, PaymentRow, Select, colors, money, s, statusTone } from '../../ui'

type Range = 'today' | 'week' | 'month' | 'custom'
const DAYS_BACK = { today: 0, week: 6, month: 29 }
const shortDate = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

export default function Reports() {
  const [range, setRange] = useState<Range>('week')
  const [from, setFrom] = useState(dayStart(6)) // the custom range, as local midnights
  const [to, setTo] = useState(dayStart(0))
  const [picking, setPicking] = useState<'from' | 'to'>()
  const [method, setMethod] = useState<'all' | Method>('all')
  const [status, setStatus] = useState<'all' | Status>('all')

  const query: Record<string, string> =
    range === 'custom'
      ? { from: String(from), to: String(new Date(to).setHours(23, 59, 59, 999)) } // the end day counts in full
      : { from: String(dayStart(DAYS_BACK[range])) }
  if (method !== 'all') query.method = method
  if (status !== 'all') query.status = status
  const { report, error, reload } = usePayments(query)

  const pick = (which: 'from' | 'to') => setPicking(picking === which ? undefined : which)

  return (
    // shortcut: renders every row at once; go back to a FlatList once a report can hold hundreds of payments.
    <ScrollView contentContainerStyle={{ paddingBottom: 96 }}>
      {/* The filters and the total sit on the slate band, like Home: it leaves room for the status bar on the right on iPhone Duo. */}
      <View style={{ backgroundColor: colors.slate, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 60, gap: 16 }}>
        {/* Slate above the band, so pulling down past the top on iOS shows slate, not the grey background. */}
        <View style={{ position: 'absolute', left: 0, right: 0, top: -1000, height: 1000, backgroundColor: colors.slate }} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Select title="Date range" options={[['today', 'Today'], ['week', '7 days'], ['month', '30 days'], ['custom', 'Custom']]} value={range} onChange={r => { setRange(r); setPicking(undefined) }} />
          <Select title="Payment method" options={[['all', 'All methods'], ['card', 'Card', 'card-outline'], ['check', 'Check', 'document-text-outline']]} value={method} onChange={setMethod} />
          <Select title="Status" options={[['all', 'All statuses'], ['approved', 'Approved'], ['pending', 'Pending'], ['declined', 'Declined']]} value={status} onChange={setStatus} />
        </View>
        {range === 'custom' && (
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <DateButton label="From" ms={from} open={picking === 'from'} onPress={() => pick('from')} />
            <DateButton label="To" ms={to} open={picking === 'to'} onPress={() => pick('to')} />
          </View>
        )}
        {range === 'custom' && picking && (
          // A dialog on Android; on iOS a calendar under the dates (white on the slate band) that closes once a day is picked.
          <DateTimePicker
            value={new Date(picking === 'from' ? from : to)}
            mode="date"
            display={Platform.OS === 'ios' ? 'inline' : 'default'}
            accentColor={colors.yellow}
            themeVariant="dark"
            minimumDate={picking === 'to' ? new Date(from) : undefined}
            maximumDate={picking === 'from' ? new Date(to) : new Date()}
            onChange={(event, date) => {
              setPicking(undefined)
              if (event.type === 'set' && date) (picking === 'from' ? setFrom : setTo)(date.setHours(0, 0, 0, 0))
            }}
          />
        )}
        <View>
          <Text style={[s.label, { color: colors.onSlate }]}>
            Total{report && ` · ${report.totals.all.count} ${report.totals.all.count === 1 ? 'payment' : 'payments'}`}
          </Text>
          <Text style={[s.money, { color: 'white' }]}>{report ? money(report.totals.all.cents) : '–'}</Text>
        </View>
      </View>

      {report ? <Totals totals={report.totals} /> : <Loading error={error} onRetry={reload} />}
      <View style={{ padding: 16, gap: 12 }}>
        {report && report.payments.length === 0 && <Text style={[s.small, { textAlign: 'center', padding: 24 }]}>No payments match these filters.</Text>}
        {!!report?.payments.length && (
          <View style={s.list}>
            {report.payments.map(p => (
              <PaymentRow key={p.id} payment={p} />
            ))}
          </View>
        )}
      </View>
    </ScrollView>
  )
}

const DateButton = ({ label, ms, open, onPress }: { label: string; ms: number; open: boolean; onPress: () => void }) => (
  <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label} ${shortDate(ms)}`} style={({ pressed }) => [s.input, { flex: 1 }, open && { borderColor: colors.yellow, borderWidth: 2 }, pressed && s.pressed]}>
    <Ionicons name="calendar-outline" size={20} color={colors.secondary} />
    <View>
      <Text style={s.small}>{label}</Text>
      <Text style={[s.body, { fontWeight: '600' }]}>{shortDate(ms)}</Text>
    </View>
  </Pressable>
)

function Totals({ totals }: { totals: Report['totals'] }) {
  return (
    <View style={[s.card, { marginHorizontal: 16, marginTop: -44 }]}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(['approved', 'pending', 'declined'] as const).map(key => (
          <View key={key} style={{ flex: 1, gap: 6 }}>
            <Text style={[s.pill, statusTone[key], { alignSelf: 'flex-start' }]}>{totals[key].count} {key}</Text>
            <Text style={[s.rowTitle, { fontVariant: ['tabular-nums'] }]} numberOfLines={1} adjustsFontSizeToFit>
              {money(totals[key].cents)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  )
}
