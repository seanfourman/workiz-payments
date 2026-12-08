// The Workiz look (tokens from docs/research/workiz) and the few building blocks every screen shares.
import Ionicons from '@expo/vector-icons/Ionicons'
import { useEffect, useRef, useState, type ComponentProps } from 'react'
import { ActivityIndicator, Animated, Modal, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions, type TextInputProps } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Payment } from '../../shared/validation'

export type IconName = ComponentProps<typeof Ionicons>['name']

export const colors = {
  yellow: '#FFD400',
  yellowPressed: '#D9B400',
  yellowTint: '#FFF8D6',
  slate: '#3B4B52',
  onSlate: '#C9D4D8', // secondary text on the slate bar
  text: '#23282B',
  secondary: '#566B73', // Workiz grey, darkened to 4.5:1 so it reads outdoors
  background: '#F6F8FA',
  fill: '#EBF0F1',
  card: '#FFFFFF',
  border: '#E4E9EC',
  inputBorder: '#C9D4D8',
  green: '#15803D', // Workiz green, darkened to 4.5:1 for the active tab on white
  error: '#DC2626',
}

/** Slate bar with a yellow title, like the Workiz app. */
export const header = {
  headerStyle: { backgroundColor: colors.slate },
  headerTintColor: colors.yellow,
  headerTitleStyle: { fontWeight: '700' as const },
  headerShadowVisible: false,
}

export const statusTone = {
  approved: { backgroundColor: '#D0FAE6', color: '#004A2D' },
  pending: { backgroundColor: '#FAE6BB', color: '#693C00' },
  declined: { backgroundColor: '#FFDCD7', color: '#6C1517' },
}
export const statusDot = { approved: '#39CF7E', pending: '#EBA851', declined: '#F45F42' }

export const money = (cents: number) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })

type ButtonProps = { title: string; onPress: () => void; icon?: IconName; tonal?: boolean; disabled?: boolean; busy?: boolean }

export function Button({ title, onPress, icon, tonal, disabled, busy }: ButtonProps) {
  const fill = (pressed: boolean) => (tonal ? (pressed ? colors.border : colors.fill) : pressed ? colors.yellowPressed : colors.yellow)
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || busy, busy }}
      style={({ pressed }) => [s.button, { backgroundColor: fill(pressed) }, disabled && { opacity: 0.5 }]}
    >
      {busy ? <ActivityIndicator color={colors.text} /> : icon && <Ionicons name={icon} size={20} color={colors.text} />}
      <Text style={s.buttonText}>{title}</Text>
    </Pressable>
  )
}

export function Field({ label, error, icon, ...input }: TextInputProps & { label: string; error?: string; icon?: IconName }) {
  const [focused, setFocused] = useState(false)
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <View style={[s.input, focused && { borderColor: colors.slate }, !!error && { borderColor: colors.error }]}>
        {icon && <Ionicons name={icon} size={20} color={colors.secondary} />}
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={colors.secondary}
          style={s.inputText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          {...input}
        />
      </View>
      {!!error && <Text style={s.error}>{error}</Text>}
    </View>
  )
}

/** One choice out of a few, like the iOS segmented control. */
export function Segmented<T extends string>({ options, value, onChange }: { options: [T, string, IconName?][]; value: T; onChange: (value: T) => void }) {
  return (
    <View style={s.segmented} accessibilityRole="radiogroup">
      {options.map(([key, label, icon]) => {
        const on = key === value
        return (
          <Pressable key={key} onPress={() => onChange(key)} accessibilityRole="radio" accessibilityState={{ checked: on }} style={({ pressed }) => [s.segment, on && s.segmentOn, pressed && s.pressed]}>
            {icon && <Ionicons name={icon} size={18} color={on ? colors.text : colors.secondary} />}
            <Text style={[s.segmentText, on && { color: colors.text }]}>{label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

/** A grey "7 days ▾" pill that opens a bottom sheet of choices, like the filters in the Workiz app. */
export function Select<T extends string>({ title, options, value, onChange }: { title: string; options: [T, string, IconName?][]; value: T; onChange: (value: T) => void }) {
  const [open, setOpen] = useState(false)
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const shown = useRef(new Animated.Value(0)).current // 0 = sheet below the screen, 1 = sheet up
  const slide = (to: 0 | 1, done?: () => void) => Animated.timing(shown, { toValue: to, duration: to ? 260 : 200, useNativeDriver: true }).start(done)
  const close = () => slide(0, () => setOpen(false))
  const label = options.find(([key]) => key === value)?.[1]
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`${title}: ${label}`} hitSlop={4} style={({ pressed }) => [s.select, pressed && s.pressed]}>
        <Text style={s.selectText}>{label}</Text>
        <Ionicons name="chevron-down" size={16} color={colors.text} />
      </Pressable>
      {/* The sheet slides up from the bottom while the dim fades in, and slides back down on a choice or a tap outside. */}
      <Modal visible={open} transparent animationType="none" statusBarTranslucent onShow={() => slide(1)} onRequestClose={close}>
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Animated.View style={[StyleSheet.absoluteFill, s.backdrop, { opacity: shown }]}>
            <Pressable style={{ flex: 1 }} onPress={close} accessibilityLabel="Close" />
          </Animated.View>
          <Animated.View style={[s.sheet, { paddingBottom: 16 + insets.bottom, transform: [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }) }] }]}>
            <View style={s.grabber} />
            <Text style={s.title}>{title}</Text>
            {options.map(([key, text, icon]) => (
              <Pressable key={key} onPress={() => { onChange(key); close() }} accessibilityRole="radio" accessibilityState={{ checked: key === value }} style={({ pressed }) => [s.option, pressed && s.pressed]}>
                {icon && <Ionicons name={icon} size={22} color={colors.secondary} />}
                <Text style={[s.body, { flex: 1 }]}>{text}</Text>
                {key === value && <Ionicons name="checkmark" size={22} color={colors.text} />}
              </Pressable>
            ))}
          </Animated.View>
        </View>
      </Modal>
    </>
  )
}

export function PaymentRow({ payment: p }: { payment: Payment }) {
  const justNow = Date.now() - p.createdAt < 2 * 60_000 // the payment you just took stands out on return
  const detail = p.card ? `${p.card.brand} •••• ${p.card.last4}` : `Check #${p.check?.checkNumber}`
  const when = justNow ? 'Just now' : new Date(p.createdAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
  // Fades in when it first appears. Rows are keyed by id and the tabs stay mounted, so a row already on screen never fades again.
  // Not LayoutAnimation: on the new architecture it crashed the app on iOS when Home took in a new payment.
  const opacity = useRef(new Animated.Value(0)).current
  useEffect(() => {
    Animated.timing(opacity, { toValue: 1, duration: 400, useNativeDriver: true }).start()
  }, [opacity])
  return (
    <Animated.View style={[s.row, justNow && s.rowNew, { opacity }]}>
      <Ionicons name={p.card ? 'card-outline' : 'document-text-outline'} size={22} color={colors.secondary} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.rowTitle} numberOfLines={1}>{p.customer}</Text>
        <Text style={s.small} numberOfLines={1}>{detail} · {when}</Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 4 }}>
        <Text style={[s.rowTitle, { fontVariant: ['tabular-nums'] }]}>{money(p.amountCents)}</Text>
        <Text style={[s.pill, statusTone[p.status]]}>{p.status}</Text>
      </View>
    </Animated.View>
  )
}

export const Banner = ({ message }: { message: string }) => (
  <View style={s.banner} accessibilityRole="alert">
    <Ionicons name="alert-circle" size={20} color={statusTone.declined.color} />
    <Text style={[s.small, { flex: 1, color: statusTone.declined.color }]}>{message}</Text>
  </View>
)

/** Spinner while loading, or the error and a way to load again once loading failed. */
export const Loading = ({ error, onRetry }: { error: string; onRetry: () => void }) => (
  <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 12 }}>
    {error ? (
      <>
        <Banner message={error} />
        <Button title="Try again" icon="refresh" tonal onPress={onRetry} />
      </>
    ) : (
      <ActivityIndicator color={colors.slate} />
    )}
  </View>
)

const shadow = { shadowColor: '#1C1F20', shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 }

export const s = StyleSheet.create({
  screen: { padding: 16, gap: 16 },
  card: { backgroundColor: colors.card, borderRadius: 12, padding: 16, gap: 12, borderWidth: 1, borderColor: colors.border, ...shadow },
  title: { fontSize: 18, fontWeight: '700', color: colors.text, letterSpacing: -0.2 },
  money: { fontSize: 40, fontWeight: '700', color: colors.text, letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  body: { fontSize: 16, color: colors.text },
  label: { fontSize: 14, fontWeight: '500', color: colors.secondary },
  small: { fontSize: 13, color: colors.secondary },
  error: { fontSize: 13, color: colors.error },
  input: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 52, borderRadius: 8, borderWidth: 1, borderColor: colors.inputBorder, backgroundColor: colors.card, paddingHorizontal: 14 },
  inputText: { flex: 1, height: '100%', fontSize: 16, color: colors.text },
  button: { height: 52, borderRadius: 8, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  buttonText: { fontSize: 16, fontWeight: '600', color: colors.text },
  segmented: { flexDirection: 'row', backgroundColor: colors.fill, borderRadius: 10, padding: 3 },
  segment: { flex: 1, height: 44, borderRadius: 8, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  segmentOn: { backgroundColor: colors.card, ...shadow },
  segmentText: { fontSize: 14, fontWeight: '600', color: colors.secondary },
  select: { height: 40, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderRadius: 999, backgroundColor: colors.fill },
  selectText: { fontSize: 14, fontWeight: '600', color: colors.text },
  backdrop: { flex: 1, backgroundColor: 'rgba(28,31,32,0.45)' },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 16, gap: 4 },
  grabber: { alignSelf: 'center', width: 36, height: 5, borderRadius: 3, backgroundColor: colors.inputBorder, marginBottom: 8 },
  option: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  // Rows sit in one white card (s.list), split by hairlines like Workiz lists.
  list: { backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.border, ...shadow },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  rowNew: { backgroundColor: colors.yellowTint, borderRadius: 12, borderWidth: 2, borderColor: colors.yellow, borderBottomWidth: 2, borderBottomColor: colors.yellow },
  rowTitle: { fontSize: 16, fontWeight: '600', color: colors.text },
  pill: { fontSize: 12, fontWeight: '600', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden', textTransform: 'capitalize' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 8, backgroundColor: statusTone.declined.backgroundColor },
  dot: { width: 8, height: 8, borderRadius: 4 },
  pressed: { opacity: 0.6 }, // tap feedback on both platforms (an Android ripple draws square on rounded shapes)
  iconCircle: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.yellowTint, alignItems: 'center', justifyContent: 'center' },
})
