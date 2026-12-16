/**
 * Device tier classification and capability detection.
 * Normative rules: PERFORMANCE_AND_COMPATIBILITY.md §2.
 */

export type DeviceTier = 'low' | 'mid' | 'high'

export interface DeviceCapabilities {
  tier: DeviceTier
  webgpu: boolean
  shaderF16: boolean
  deviceMemoryGB?: number
  cores?: number
  isMobile: boolean
  isIOS: boolean
  isStandalone: boolean
  crossOriginIsolated: boolean
  wasmSimd: boolean
}

export interface TierClassifyInput {
  isMobile: boolean
  webgpu: boolean
  shaderF16: boolean
  deviceMemoryGB?: number
  cores?: number
}

export interface TierConfig {
  embedBatchSize: number
  embedBatchSizeWebGpu: number
  maxLoadedVectors: number
  maxLoadedDocs: number
  ocrWorkers: number
  autoPrepareAllowed: boolean
  embedWithWebGpuDuringWebLlm: boolean
}

export function classifyTier(input: TierClassifyInput): DeviceTier {
  const { isMobile, webgpu, shaderF16, deviceMemoryGB, cores } = input

  if (!isMobile) {
    if (
      (webgpu && shaderF16) ||
      ((deviceMemoryGB === undefined || deviceMemoryGB >= 8) && cores !== undefined && cores >= 8)
    ) {
      return 'high'
    }
    return 'mid'
  }

  // Mobile classification (conservative when hardware hints are missing)
  if (deviceMemoryGB !== undefined && deviceMemoryGB >= 6) {
    return 'mid'
  }
  if (deviceMemoryGB !== undefined && deviceMemoryGB <= 4) {
    return 'low'
  }
  if (webgpu) {
    return 'mid'
  }
  if (cores === undefined || cores <= 4) {
    return 'low'
  }
  return 'low'
}

export function getTierConfig(tier: DeviceTier): TierConfig {
  switch (tier) {
    case 'high':
      return {
        embedBatchSize: 16,
        embedBatchSizeWebGpu: 32,
        maxLoadedVectors: 120000,
        maxLoadedDocs: 12,
        ocrWorkers: 2,
        autoPrepareAllowed: true,
        embedWithWebGpuDuringWebLlm: true,
      }
    case 'mid':
      return {
        embedBatchSize: 16,
        embedBatchSizeWebGpu: 32,
        maxLoadedVectors: 60000,
        maxLoadedDocs: 8,
        ocrWorkers: 1,
        autoPrepareAllowed: true,
        embedWithWebGpuDuringWebLlm: false,
      }
    case 'low':
      return {
        embedBatchSize: 8,
        embedBatchSizeWebGpu: 8,
        maxLoadedVectors: 30000,
        maxLoadedDocs: 4,
        ocrWorkers: 1,
        autoPrepareAllowed: false,
        embedWithWebGpuDuringWebLlm: false,
      }
  }
}

function checkWasmSimd(): boolean {
  try {
    if (typeof WebAssembly === 'undefined' || typeof WebAssembly.validate !== 'function') {
      return false
    }
    // Minimal valid WASM module containing a v128.const SIMD instruction
    const simdProbe = new Uint8Array([
      0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, 0x01, 0x05, 0x01, 0x60, 0x00, 0x01, 0x7b,
      0x03, 0x02, 0x01, 0x00, 0x0a, 0x16, 0x01, 0x14, 0x00, 0xfd, 0x0c, 0x00, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x0b,
    ])
    return WebAssembly.validate(simdProbe)
  } catch {
    return false
  }
}

let cachedCapabilitiesPromise: Promise<DeviceCapabilities> | null = null

export function detectCapabilities(): Promise<DeviceCapabilities> {
  if (cachedCapabilitiesPromise) return cachedCapabilitiesPromise

  cachedCapabilitiesPromise = (async () => {
    const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & {
      deviceMemory?: number
      standalone?: boolean
      userAgentData?: { mobile?: boolean }
    }) : undefined

    const win = typeof window !== 'undefined' ? window : undefined

    const ua = nav?.userAgent || ''
    const isIOS =
      /iPad|iPhone|iPod/.test(ua) ||
      (ua.includes('Mac') && typeof document !== 'undefined' && 'ontouchend' in document)

    const coarsePointer = Boolean(win?.matchMedia?.('(pointer: coarse)')?.matches)
    const narrowScreen = win ? win.innerWidth < 1024 : false
    const isMobile =
      Boolean(nav?.userAgentData?.mobile) || isIOS || (coarsePointer && narrowScreen)

    const isStandalone = Boolean(
      win?.matchMedia?.('(display-mode: standalone)')?.matches || nav?.standalone === true,
    )

    const deviceMemoryGB = typeof nav?.deviceMemory === 'number' ? nav.deviceMemory : undefined
    const cores = typeof nav?.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : undefined

    let webgpu = false
    let shaderF16 = false
    try {
      const gpu = (nav as (Navigator & { gpu?: { requestAdapter: () => Promise<{ features?: { has: (f: string) => boolean } } | null> } }) | undefined)?.gpu
      if (gpu) {
        const adapter = await gpu.requestAdapter()
        if (adapter) {
          webgpu = true
          shaderF16 = Boolean(adapter.features?.has('shader-f16'))
        }
      }
    } catch {
      webgpu = false
      shaderF16 = false
    }

    const tier = classifyTier({ isMobile, webgpu, shaderF16, deviceMemoryGB, cores })

    return {
      tier,
      webgpu,
      shaderF16,
      deviceMemoryGB,
      cores,
      isMobile,
      isIOS,
      isStandalone,
      crossOriginIsolated: typeof globalThis !== 'undefined' && Boolean((globalThis as { crossOriginIsolated?: boolean }).crossOriginIsolated),
      wasmSimd: checkWasmSimd(),
    }
  })()

  return cachedCapabilitiesPromise
}
