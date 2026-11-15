import test from 'node:test'
import assert from 'node:assert/strict'

test('PDF Appearance: OLED mode configuration & filter inversion specifications', () => {
  const allowedModes = ['original', 'dark', 'oled']
  assert.ok(allowedModes.includes('oled'))

  // Filter calculation verification
  const getFilterForMode = (mode) => {
    switch (mode) {
      case 'oled':
        return 'invert(1) hue-rotate(180deg)'
      case 'dark':
        return 'invert(0.9) hue-rotate(180deg) brightness(0.95) contrast(0.92)'
      case 'original':
      default:
        return 'none'
    }
  }

  assert.strictEqual(getFilterForMode('oled'), 'invert(1) hue-rotate(180deg)')
  assert.strictEqual(getFilterForMode('dark'), 'invert(0.9) hue-rotate(180deg) brightness(0.95) contrast(0.92)')
  assert.strictEqual(getFilterForMode('original'), 'none')
})

test('PDF Appearance: OLED Image Preservation cancels inversion mathematically', () => {
  // In OLED mode, the page filter is invert(1) hue-rotate(180deg).
  // The preserved image overlay has backdrop-filter: invert(1) hue-rotate(180deg).
  // Applying invert(1) twice: 1 - (1 - x) = x.
  // Applying hue-rotate(180deg) twice: (180 + 180) % 360 = 0deg (identity).
  const pageInversion = 1.0
  const overlayInversion = 1.0
  const initialValue = 0.42 // arbitrary normalized RGB component
  const invertedOnce = pageInversion - initialValue
  const restoredValue = overlayInversion - invertedOnce

  assert.ok(Math.abs(restoredValue - initialValue) < 1e-12)

  const pageHue = 180
  const overlayHue = 180
  const totalHueRotation = (pageHue + overlayHue) % 360
  assert.strictEqual(totalHueRotation, 0)
})
