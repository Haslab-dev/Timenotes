#!/usr/bin/env bun
/**
 * Non-destructive Turso -> D1 Migration CLI
 * Usage:
 *   bun run scripts/migrate-turso-to-d1.ts --input ./turso-dump.json --output ./database/migrated-data.sql
 *   or with env vars TURSO_DATABASE_URL + TURSO_AUTH_TOKEN to export directly via Turso HTTP pipeline.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { buildD1MigrationSql, type LegacyDump } from '../src/lib/migration/turso-to-d1'

function parseArgs(argv: string[]) {
  const args: Record<string, string> = {}
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i].startsWith('--') && i + 1 < argv.length) {
      args[argv[i].slice(2)] = argv[i + 1]
      i += 1
    }
  }
  return args
}

async function fetchTableFromTurso<T>(baseUrl: string, token: string, table: string): Promise<T[]> {
  const httpUrl = baseUrl.replace(/^libsql:\/\//, 'https://').replace(/\/$/, '')
  const res = await fetch(`${httpUrl}/v2/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      requests: [{ type: 'execute', stmt: { sql: `SELECT * FROM ${table}` } }, { type: 'close' }],
    }),
  })

  if (!res.ok) {
    throw new Error(`Turso query failed for ${table}: ${res.status} ${await res.text()}`)
  }

  const data = (await res.json()) as {
    results?: Array<{
      type: string
      response?: {
        result?: {
          cols: Array<{ name: string }>
          rows: Array<Array<{ type: string; value?: string | null }>>
        }
      }
    }>
  }

  const result = data.results?.[0]?.response?.result
  if (!result) return []

  const cols = result.cols.map((c) => c.name)
  return result.rows.map((row) => {
    const obj: Record<string, unknown> = {}
    cols.forEach((col, idx) => {
      const cell = row[idx]
      if (!cell || cell.type === 'null') {
        obj[col] = null
      } else if (cell.type === 'integer' || cell.type === 'float') {
        obj[col] = Number(cell.value)
      } else {
        obj[col] = cell.value ?? null
      }
    })
    return obj as T
  })
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const outputPath = args.output ?? 'database/migrated-data.sql'

  let dump: LegacyDump
  if (args.input) {
    dump = JSON.parse(readFileSync(args.input, 'utf-8')) as LegacyDump
  } else {
    const url = process.env.TURSO_DATABASE_URL || process.env.VITE_TURSO_DATABASE_URL
    const token = process.env.TURSO_AUTH_TOKEN || process.env.VITE_TURSO_AUTH_TOKEN
    if (!url || !token) {
      console.error('Provide --input <dump.json> or set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN.')
      process.exit(1)
    }

    const safeFetch = async <T>(table: string): Promise<T[]> => {
      try {
        return await fetchTableFromTurso<T>(url, token, table)
      } catch {
        return []
      }
    }

    dump = {
      users: await safeFetch('users'),
      projects: await safeFetch('projects'),
      notes: await safeFetch('notes'),
      books: await safeFetch('books'),
      book_pages: await safeFetch('book_pages'),
      markdown_docs: await safeFetch('markdown_docs'),
      tasks: await safeFetch('tasks'),
      time_entries: await safeFetch('time_entries'),
      tags: await safeFetch('tags'),
      time_entry_tags: await safeFetch('time_entry_tags'),
      note_tags: await safeFetch('note_tags'),
    }
  }

  const { sql, stats } = buildD1MigrationSql(dump)
  writeFileSync(outputPath, sql, 'utf-8')
  console.log(`Migration SQL written to ${outputPath}`, stats)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
