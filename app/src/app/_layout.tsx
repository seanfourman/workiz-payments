import Ionicons from '@expo/vector-icons/Ionicons'
import { Stack, router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useState } from 'react'
import { Pressable } from 'react-native'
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
        <Stack.Screen
          name="pay"
          options={{
            presentation: 'modal',
            title: 'New payment',
            // An iOS sheet has no back button, only a swipe down, so give it a visible way out.
            headerLeft: () => (
              <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Close" hitSlop={12} style={({ pressed }) => [{ marginRight: 16 }, pressed && { opacity: 0.6 }]}>
                <Ionicons name="close" size={28} color={colors.yellow} />
              </Pressable>
            ),
          }}
        />
      </Stack>
    </>
  )
}
