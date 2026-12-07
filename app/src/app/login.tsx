import Ionicons from '@expo/vector-icons/Ionicons'
import { router } from 'expo-router'
import { useState } from 'react'
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, Text, View } from 'react-native'
import { login } from '../api'
import { Banner, Button, Field, colors, s } from '../ui'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [tried, setTried] = useState(false)
  const [failure, setFailure] = useState('')
  const [sending, setSending] = useState(false)

  const problems: Record<string, string> = {}
  if (!/^\S+@\S+\.\S+$/.test(email.trim())) problems.email = 'Enter a valid email'
  if (!password) problems.password = 'Enter your password'
  const errors = tried ? problems : {} // shown after the first tap, then live

  async function submit() {
    setTried(true)
    if (Object.keys(problems).length) return

    setSending(true)
    setFailure('')
    try {
      await login(email, password)
      router.replace('/')
    } catch (e) {
      setFailure((e as Error).message)
    } finally {
      setSending(false)
    }
  }

  return (
    // A tap anywhere outside the fields closes the keyboard; accessible={false} keeps the fields separate for screen readers.
    <Pressable onPress={Keyboard.dismiss} accessible={false} style={{ flex: 1 }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.slate, justifyContent: 'center', padding: 24, gap: 32 }}>
        <View style={{ gap: 8 }}>
          <View style={[s.iconCircle, { backgroundColor: colors.yellow, borderRadius: 16, marginBottom: 8 }]}>
            <Ionicons name="card" size={28} color={colors.text} />
          </View>
          <Text style={{ fontSize: 32, fontWeight: '700', color: colors.yellow, letterSpacing: -0.5 }}>
            Workiz <Text style={{ color: 'white' }}>Payments</Text>
          </Text>
          <Text style={[s.body, { color: colors.onSlate }]}>Sign in to take payments on the job.</Text>
        </View>
        <View style={[s.card, { gap: 16 }]}>
          <Field label="Email" icon="mail-outline" value={email} onChangeText={setEmail} error={errors.email} autoCapitalize="none" autoComplete="email" keyboardType="email-address" placeholder="you@company.com" />
          <Field label="Password" icon="lock-closed-outline" value={password} onChangeText={setPassword} error={errors.password} secureTextEntry onSubmitEditing={submit} />
          {!!failure && <Banner message={failure} />}
          <Button title="Sign in" busy={sending} onPress={submit} />
        </View>
      </KeyboardAvoidingView>
    </Pressable>
  )
}
