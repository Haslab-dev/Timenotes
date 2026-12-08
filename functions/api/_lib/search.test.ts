import { describe, expect, test } from 'bun:test'
import { sanitizeFtsQuery } from './search'

describe('hybrid search FTS5 query sanitizer', () => {
  test('sanitizes special characters and produces prefix OR query', () => {
    expect(sanitizeFtsQuery('HAS-12 auth')).toBe('"HAS-12"* OR "auth"*')
    expect(sanitizeFtsQuery('  "hello" (world)*  ')).toBe('"hello"* OR "world"*')
    expect(sanitizeFtsQuery('   ')).toBe('')
  })
})
