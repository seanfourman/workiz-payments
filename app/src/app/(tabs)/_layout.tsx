import Ionicons from '@expo/vector-icons/Ionicons'
import { Redirect, Tabs, router } from 'expo-router'
import { Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { isLoggedIn } from '../../api'
import { colors, header } from '../../ui'

const TAB_BAR_HEIGHT = 49

// Filled icon on the active tab, outline on the others, like the Workiz app.
const tabIcon = (name: 'home' | 'bar-chart' | 'person') => ({ color, size, focused }: { color: unknown; size: number; focused: boolean }) => (
  <Ionicons name={focused ? name : `${name}-outline`} color={color as string} size={size} />
)

export default function TabsLayout() {
  const insets = useSafeAreaInsets()
  if (!isLoggedIn()) return <Redirect href="/login" />

  return (
    <View style={{ flex: 1 }}>
      <Tabs
        screenOptions={{
          ...header,
          // A big title on the left, like the Workiz app; iOS would centre a small one.
          headerTitleAlign: 'left',
          headerTitleStyle: { fontSize: 26, fontWeight: '800', letterSpacing: -0.5 },
          sceneStyle: { backgroundColor: colors.background },
          tabBarActiveTintColor: colors.green,
          tabBarInactiveTintColor: colors.secondary,
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: tabIcon('home') }} />
        <Tabs.Screen name="reports" options={{ title: 'Reports', tabBarIcon: tabIcon('bar-chart') }} />
        <Tabs.Screen name="account" options={{ title: 'Account', tabBarIcon: tabIcon('person') }} />
      </Tabs>
      {/* Add Payment from any screen: the yellow "+" floats above every tab, like in the Workiz app. */}
      <Pressable
        onPress={() => router.push('/pay')}
        accessibilityRole="button"
        accessibilityLabel="New payment"
        android_ripple={{ color: colors.yellowPressed, borderless: true, radius: 30 }}
        style={{
          position: 'absolute', right: 16, bottom: insets.bottom + TAB_BAR_HEIGHT + 16,
          width: 60, height: 60, borderRadius: 30, backgroundColor: colors.yellow, alignItems: 'center', justifyContent: 'center',
          shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 6,
        }}
      >
        <Ionicons name="add" size={34} color={colors.text} />
      </Pressable>
    </View>
  )
}
