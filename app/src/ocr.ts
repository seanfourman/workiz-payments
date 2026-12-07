// The OCR boundary: a photo goes in, the fields come out. Screens only know these two functions.
// shortcut: both are mocks, since Expo Go has no on-device text recognition. To make them real,
// keep the signatures and read the photo with ML Kit in a development build.
import type { PictureRef } from 'expo-camera'

const reading = () => new Promise(resolve => setTimeout(resolve, 800))

export async function scanCard(_photo: PictureRef) {
  await reading()
  return { number: '4242424242424242', expiry: '12/29' }
}

export async function scanCheck(_photo: PictureRef) {
  await reading()
  return { routing: '021000021', account: '000123456789', checkNumber: String(1000 + Math.floor(Math.random() * 9000)) }
}
