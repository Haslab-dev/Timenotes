import { describe, expect, test } from 'bun:test'
import {
  decryptSecret,
  encryptSecret,
  generateMcpToken,
  hashPassword,
  sha256Hex,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from './auth'

describe('Workers WebCrypto auth utilities', () => {
  test('hashPassword & verifyPassword round-trip', async () => {
    const hash = await hashPassword('super-secret-password')
    expect(hash.startsWith('pbkdf2$')).toBe(true)
    expect(await verifyPassword('super-secret-password', hash)).toBe(true)
    expect(await verifyPassword('wrong-password', hash)).toBe(false)
  })

  test('signSessionToken & verifySessionToken validate signature and expiry', async () => {
    const secret = 'test-secret-key-at-least-32-chars'
    const token = await signSessionToken({ sub: 'u1', email: 'lutfi@example.com', name: 'Lutfi' }, secret, 3600)
    const verified = await verifySessionToken(token, secret)
    expect(verified?.sub).toBe('u1')
    expect(verified?.email).toBe('lutfi@example.com')

    expect(await verifySessionToken(token, 'wrong-secret')).toBeNull()

    const expired = await signSessionToken({ sub: 'u1', email: 'lutfi@example.com', name: 'Lutfi' }, secret, -10)
    expect(await verifySessionToken(expired, secret)).toBeNull()
  })

  test('generateMcpToken & sha256Hex produce prefixed tokens and deterministic hashes', async () => {
    const { rawToken, prefix } = generateMcpToken()
    expect(rawToken.startsWith('tn_mcp_')).toBe(true)
    expect(rawToken.startsWith(prefix)).toBe(true)
    const h1 = await sha256Hex(rawToken)
    const h2 = await sha256Hex(rawToken)
    expect(h1).toBe(h2)
    expect(h1.length).toBe(64)
  })

  test('encryptSecret & decryptSecret round-trip and reject wrong key', async () => {
    const encrypted = await encryptSecret('my-db-pass-123!', 'secret-key-1')
    expect(encrypted.startsWith('v1$')).toBe(true)
    expect(encrypted).not.toContain('my-db-pass-123!')
    expect(await decryptSecret(encrypted, 'secret-key-1')).toBe('my-db-pass-123!')
    await expect(decryptSecret(encrypted, 'wrong-key')).rejects.toThrow()
  })
})
