import type { ClinicalReport } from '../types.ts'

/**
 * Decode a base64url-encoded ClinicalReport from a URL fragment.
 */
export function decodeReport(encoded: string): ClinicalReport | null {
  try {
    let b64 = encoded.replace(/-/g, '+').replace(/_/g, '/')
    while (b64.length % 4 !== 0) b64 += '='
    const binary = atob(b64)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    const json = new TextDecoder().decode(bytes)
    return JSON.parse(json) as ClinicalReport
  } catch {
    return null
  }
}

/**
 * Encode a ClinicalReport to a base64url string for sharing.
 */
export function encodeReport(report: ClinicalReport): string {
  const json = JSON.stringify(report)
  const bytes = new TextEncoder().encode(json)
  let binary = ''
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
