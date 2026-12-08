export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>
  all<T = Record<string, unknown>>(): Promise<{ results: T[]; success: boolean; meta?: unknown }>
  run(): Promise<{ success: boolean; meta?: { changes?: number } }>
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<Array<{ results: T[]; success: boolean }>>
}

export interface R2Bucket {
  put(key: string, value: ArrayBuffer | ReadableStream | string, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>
  get(key: string): Promise<{ body: ReadableStream; httpMetadata?: { contentType?: string } } | null>
}

export interface VectorizeMatch {
  id: string
  score: number
  metadata?: Record<string, string | number | boolean>
}

export interface VectorizeIndex {
  upsert(vectors: Array<{ id: string; values: number[]; metadata?: Record<string, string | number | boolean> }>): Promise<unknown>
  query(vector: number[], options?: { topK?: number; filter?: Record<string, unknown>; returnMetadata?: 'all' | 'indexed' | 'none' }): Promise<{ matches: VectorizeMatch[] }>
  deleteByIds(ids: string[]): Promise<unknown>
}

export interface AiBinding {
  run(model: string, input: { text: string[] }): Promise<{ data: number[][] }>
}

export interface Env {
  DB: D1Database
  IMAGES?: R2Bucket
  VECTORIZE?: VectorizeIndex
  AI?: AiBinding
  AUTH_SECRET?: string
  R2_PUBLIC_URL?: string
}

export interface PagesContext {
  request: Request
  env: Env
  params: Record<string, string | string[]>
  waitUntil(promise: Promise<unknown>): void
}

export interface AuthUser {
  id: string
  email: string
  name: string
}
