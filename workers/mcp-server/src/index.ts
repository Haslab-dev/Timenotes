import type { Env } from '../../../functions/api/_lib/types'
import { handleMcpJsonRpc, verifyMcpPat, type JsonRpcRequest } from './mcp-core'

interface McpWorkerEnv extends Env {
  MCP_SESSION: {
    idFromName(name: string): unknown
    get(id: unknown): { fetch(request: Request): Promise<Response> }
  }
}

export class TimeNotesMcpSession {
  private readonly env: McpWorkerEnv

  constructor(_state: unknown, env: McpWorkerEnv) {
    this.env = env
  }

  async fetch(request: Request): Promise<Response> {
    const authHeader = request.headers.get('Authorization')
    const rawToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
    const verified = await verifyMcpPat(this.env, rawToken)
    if (!verified) {
      return Response.json({ error: 'Unauthorized: valid Scoped PAT required' }, { status: 401 })
    }

    if (request.method === 'POST') {
      const rpc = (await request.json()) as JsonRpcRequest
      const response = await handleMcpJsonRpc(this.env, verified, rpc)
      return Response.json(response)
    }

    if (request.method === 'GET') {
      const encoder = new TextEncoder()
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(encoder.encode(`event: endpoint\ndata: /mcp\n\n`))
        },
      })
      return new Response(stream, {
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        },
      })
    }

    return new Response('Method Not Allowed', { status: 405 })
  }
}

export default {
  async fetch(request: Request, env: McpWorkerEnv): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname === '/health') {
      return Response.json({ ok: true, service: 'timenotes-mcp-server' })
    }

    if (url.pathname === '/mcp' || url.pathname === '/sse') {
      const sessionId = request.headers.get('Mcp-Session-Id') || 'default-session'
      const stub = env.MCP_SESSION.get(env.MCP_SESSION.idFromName(sessionId))
      return stub.fetch(request)
    }

    return new Response('Not Found', { status: 404 })
  },
}
