// Full-screen camera: takes one photo, passes it to `read` (the OCR) and returns what it read.
import Ionicons from '@expo/vector-icons/Ionicons'
import { StatusBar } from 'expo-status-bar'
import { CameraView, useCameraPermissions, type PictureRef } from 'expo-camera'
import { useRef, useState } from 'react'
import { ActivityIndicator, Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { Button, colors, s } from './ui'

type Props<T> = { title: string; aspectRatio: number; read: (photo: PictureRef) => Promise<T>; onResult: (result: T) => void; onClose: () => void }

export function Scanner<T>({ title, aspectRatio, read, onResult, onClose }: Props<T>) {
  const [permission, requestPermission] = useCameraPermissions()
  const camera = useRef<CameraView>(null)
  const [ready, setReady] = useState(false)
  const [reading, setReading] = useState(false)
  const [error, setError] = useState('')

  async function capture() {
    setReading(true)
    setError('')
    try {
      // In memory only: a card photo is never written to the phone's storage.
      const photo = await camera.current!.takePictureAsync({ quality: 0.5, pictureRef: true })
      onResult(await read(photo))
    } catch {
      setError('Could not read it. Hold it flat in good light and try again.')
      setReading(false)
    }
  }

  return (
    <Modal animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      {permission?.granted ? (
        <View style={{ flex: 1, backgroundColor: 'black' }}>
          <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" onCameraReady={() => setReady(true)} />
          <View style={styles.overlay}>
            <Text style={styles.hint}>{title}</Text>
            <View style={[styles.frame, { aspectRatio }]} />
            {!!error && <Text style={[styles.hint, { color: '#FFDCD7' }]}>{error}</Text>}
            {reading ? (
              <ActivityIndicator color={colors.yellow} size="large" />
            ) : (
              <Pressable onPress={capture} disabled={!ready} accessibilityRole="button" accessibilityLabel="Take photo" style={styles.shutter} />
            )}
            <Pressable onPress={onClose} accessibilityRole="button" hitSlop={12}>
              <Text style={styles.hint}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={[s.screen, { flex: 1, justifyContent: 'center', backgroundColor: colors.background }]}>
          <StatusBar style="dark" />
          <View style={[s.iconCircle, { alignSelf: 'center' }]}>
            <Ionicons name="camera-outline" size={28} color={colors.slate} />
          </View>
          <Text style={[s.title, { textAlign: 'center' }]}>Camera access lets you scan cards and checks.</Text>
          {permission?.canAskAgain === false ? (
            <Button title="Open Settings" onPress={Linking.openSettings} />
          ) : (
            <Button title="Allow camera" onPress={requestPermission} />
          )}
          <Button title="Cancel" tonal onPress={onClose} />
        </View>
      )}
    </Modal>
  )
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 24, padding: 24 },
  frame: { width: '100%', borderWidth: 3, borderColor: colors.yellow, borderRadius: 12 },
  // The shadow keeps white text readable over a bright camera picture.
  hint: { color: 'white', fontSize: 16, fontWeight: '600', textAlign: 'center', textShadowColor: 'rgba(0,0,0,0.7)', textShadowRadius: 6 },
  shutter: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.yellow, borderWidth: 4, borderColor: 'white' },
})
