import { describe, expect, test } from 'bun:test'
import { handleMcpJsonRpc, isProjectAllowed, type VerifiedMcpToken } from './mcp-core'
import type { Env } from '../../../functions/api/_lib/types'

function createMockEnv(auditLogs: unknown[] = []): Env {
  const mockStmt = {
    bind: () => mockStmt,
    first: async () => null,
    all: async () => ({ results: [], success: true }),
    run: async () => {
      auditLogs.push(true)
      return { success: true, meta: { changes: 0 } }
    },
  }
  return {
    DB: {
      prepare: () => mockStmt,
      batch: async () => [],
    },
  }
}

describe('Remote MCP Server core', () => {
  test('isProjectAllowed enforces projectKeys scope', () => {
    const wildcard: VerifiedMcpToken = {
      tokenId: 't1',
      userId: 'u1',
      scopes: ['read'],
      projectKeys: ['*'],
    }
    const scoped: VerifiedMcpToken = {
      tokenId: 't2',
      userId: 'u1',
      scopes: ['read'],
      projectKeys: ['HAS'],
    }

    expect(isProjectAllowed(wildcard, 'INA')).toBe(true)
    expect(isProjectAllowed(scoped, 'HAS')).toBe(true)
    expect(isProjectAllowed(scoped, 'INA')).toBe(false)
    expect(isProjectAllowed(scoped, undefined)).toBe(false)
  })

  test('tools/call denies write tool when token only has read scope and records audit log', async () => {
    const audits: unknown[] = []
    const env = createMockEnv(audits)
    const readOnlyToken: VerifiedMcpToken = {
      tokenId: 't1',
      userId: 'u1',
      scopes: ['read'],
      projectKeys: ['*'],
    }

    const res = await handleMcpJsonRpc(env, readOnlyToken, {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: {
        name: 'timenotes_create_issue',
        arguments: { project_key: 'HAS', title: 'Should be denied' },
      },
    })

    expect((res as { error?: { code: number } }).error?.code).toBe(-32003)
    expect(audits.length).toBe(1)
  })

  test('initialize and tools/list return valid MCP protocol metadata', async () => {
    const env = createMockEnv()
    const token: VerifiedMcpToken = {
      tokenId: 't1',
      userId: 'u1',
      scopes: ['read'],
      projectKeys: ['*'],
    }

    const init = await handleMcpJsonRpc(env, token, { id: 1, method: 'initialize' })
    expect((init as { result: { protocolVersion: string } }).result.protocolVersion).toBe('2024-11-05')

    const tools = await handleMcpJsonRpc(env, token, { id: 2, method: 'tools/list' })
    const toolList = (tools as { result: { tools: Array<{ name: string }> } }).result.tools
    expect(toolList.length).toBe(14)
    expect(toolList.every((t) => t.name.startsWith('timenotes_'))).toBe(true)
  })
})
