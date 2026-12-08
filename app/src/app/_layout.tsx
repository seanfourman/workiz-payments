import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useState } from 'react'
import { loadSession } from '../api'
import { colors, header } from '../ui'

export default function RootLayout() {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    loadSession().then(() => setReady(true))
  }, [])
  if (!ready) return null // a split second while the saved session loads

  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{ ...header, contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="pay" options={{ presentation: 'modal', title: 'New payment' }} />
      </Stack>
    </>
  )
}
