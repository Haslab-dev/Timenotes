// WebCrypto-based auth utilities (compatible with Cloudflare Workers & Bun).

const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder()

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i]
  }
  return diff === 0
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(input))
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const keyMaterial = await crypto.subtle.importKey('raw', textEncoder.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ])
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100_000, hash: 'SHA-256' },
    keyMaterial,
    256
  )
  return `pbkdf2$${toBase64Url(salt)}$${toBase64Url(new Uint8Array(derived))}`
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (!storedHash.startsWith('pbkdf2$')) {
    return false
  }
  const parts = storedHash.split('$')
  if (parts.length !== 3) return false
  const salt = fromBase64Url(parts[1])
  const expected = fromBase64Url(parts[2])
  const keyMaterial = await crypto.subtle.importKey('raw', textEncoder.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ])
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: 100_000, hash: 'SHA-256' },
    keyMaterial,
    256
  )
  return timingSafeEqual(new Uint8Array(derived), expected)
}

export interface SessionPayload {
  sub: string
  email: string
  name: string
  exp: number
}

export async function signSessionToken(payload: Omit<SessionPayload, 'exp'>, secret: string, ttlSeconds = 60 * 60 * 24 * 7): Promise<string> {
  const header = toBase64Url(textEncoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })))
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  }
  const body = toBase64Url(textEncoder.encode(JSON.stringify(fullPayload)))
  const signingInput = `${header}.${body}`
  const key = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const sig = await crypto.subtle.sign('HMAC', key, textEncoder.encode(signingInput))
  return `${signingInput}.${toBase64Url(new Uint8Array(sig))}`
}

export async function verifySessionToken(token: string, secret: string): Promise<SessionPayload | null> {
  const parts = token.split('.')
  if (parts.length !== 3) return null
  const [header, body, sigStr] = parts
  const key = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify']
  )
  const sigBytes = fromBase64Url(sigStr)
  const valid = await crypto.subtle.verify('HMAC', key, sigBytes as BufferSource, textEncoder.encode(`${header}.${body}`))
  if (!valid) return null

  try {
    const payload = JSON.parse(textDecoder.decode(fromBase64Url(body))) as SessionPayload
    if (!payload.sub || !payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
      return null
    }
    return payload
  } catch {
    return null
  }
}

export function generateMcpToken(): { rawToken: string; prefix: string } {
  const randomBytes = crypto.getRandomValues(new Uint8Array(24))
  const rawToken = `tn_mcp_${toBase64Url(randomBytes)}`
  return { rawToken, prefix: rawToken.slice(0, 14) }
}

async function deriveAesGcmKey(secret: string): Promise<CryptoKey> {
  const keyHash = await crypto.subtle.digest('SHA-256', textEncoder.encode(secret))
  return crypto.subtle.importKey('raw', keyHash, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])
}

export async function encryptSecret(plaintext: string, secret: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await deriveAesGcmKey(secret)
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    textEncoder.encode(plaintext)
  )
  return `v1$${toBase64Url(iv)}$${toBase64Url(new Uint8Array(cipher))}`
}

export async function decryptSecret(stored: string, secret: string): Promise<string> {
  if (!stored.startsWith('v1$')) {
    return stored
  }
  const parts = stored.split('$')
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted secret format')
  }
  const iv = fromBase64Url(parts[1])
  const cipher = fromBase64Url(parts[2])
  const key = await deriveAesGcmKey(secret)
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    cipher as BufferSource
  )
  return textDecoder.decode(plain)
}
