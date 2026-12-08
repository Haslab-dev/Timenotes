import { useState } from 'react'
import {
  IconKey,
  IconLock,
  IconPlus,
  IconShieldCheck,
  IconTrash,
  IconWorld,
} from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  useCreateMcpToken,
  useMcpAuditLogs,
  useMcpTokens,
  useRevokeMcpToken,
  useSpaceProjects,
  useUpdateSpaceProject,
} from '@/features/workspace/hooks/use-workspace'
import type { McpTokenScope } from '@/lib/types'

export function McpSettingsPage() {
  const { data: tokens = [] } = useMcpTokens()
  const { data: auditLogs = [] } = useMcpAuditLogs()
  const { data: projects = [] } = useSpaceProjects()
  const createToken = useCreateMcpToken()
  const revokeToken = useRevokeMcpToken()
  const updateProject = useUpdateSpaceProject()

  const [tokenName, setTokenName] = useState('')
  const [scopes, setScopes] = useState<McpTokenScope[]>(['read'])
  const [projectScope, setProjectScope] = useState('*')
  const [newlyCreatedToken, setNewlyCreatedToken] = useState<string | null>(null)

  const toggleScope = (scope: McpTokenScope) => {
    setScopes((prev) => (prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]))
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!tokenName.trim() || scopes.length === 0) return
    const res = await createToken.mutateAsync({
      name: tokenName.trim(),
      scopes,
      projectKeys: projectScope === '*' ? ['*'] : [projectScope],
    })
    setNewlyCreatedToken(res.rawToken)
    setTokenName('')
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Remote MCP Knowledge Server</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Create Scoped Personal Access Tokens for Cursor, Claude Desktop, Windsurf, or Gemini CLI.
          Only documents and issues marked <span className="font-semibold">MCP Enabled</span> are
          exposed to AI clients.
        </p>
      </div>

      {/* Create Scoped PAT */}
      <form
        onSubmit={handleCreate}
        className="rounded-lg border border-border bg-card p-5 space-y-4"
      >
        <div className="flex items-center gap-2 text-sm font-semibold">
          <IconKey className="h-4 w-4 text-primary" />
          New Scoped Personal Access Token
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            value={tokenName}
            onChange={(e) => setTokenName(e.target.value)}
            placeholder="e.g. Cursor Local Agent"
            className="h-9 rounded-md border border-border bg-background px-3 text-sm"
          />

          <select
            value={projectScope}
            onChange={(e) => setProjectScope(e.target.value)}
            className="h-9 rounded-md border border-border bg-background px-2 text-xs"
          >
            <option value="*">All MCP-Enabled Spaces (*)</option>
            {projects.map((p) => (
              <option key={p.id} value={p.projectKey}>
                Only [{p.projectKey}] {p.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            {(['read', 'write', 'worklog'] as McpTokenScope[]).map((s) => (
              <label key={s} className="inline-flex items-center gap-1 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={scopes.includes(s)}
                  onChange={() => toggleScope(s)}
                />
                <span className="capitalize">{s}</span>
              </label>
            ))}
          </div>
        </div>

        <Button type="submit" size="sm" disabled={createToken.isPending}>
          <IconPlus className="h-4 w-4 mr-1" />
          Generate Token
        </Button>

        {newlyCreatedToken && (
          <div className="rounded-md border border-emerald-500/40 bg-emerald-500/10 p-3 space-y-1">
            <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              Copy this token now — it will not be shown again:
            </div>
            <code className="block font-mono text-xs break-all select-all">
              {newlyCreatedToken}
            </code>
          </div>
        )}
      </form>

      {/* Spaces / Projects MCP Visibility */}
      <div className="rounded-lg border border-border bg-card p-5 space-y-3">
        <div>
          <h2 className="text-sm font-semibold">Spaces / Projects MCP Access</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Toggling a Space cascades MCP visibility to all its docs and issues. You can still
            manually set any individual doc (/docs) or issue (/issues) back to Private.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {projects.map((p) => {
            const isEnabled = p.mcpVisibility === 'mcp_enabled'
            return (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: p.color }}
                  />
                  <span className="font-mono text-muted-foreground shrink-0">{p.projectKey}</span>
                  <span className="font-medium truncate">{p.name}</span>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    updateProject.mutate({
                      id: p.id,
                      mcpVisibility: isEnabled ? 'private' : 'mcp_enabled',
                    })
                  }
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-border hover:bg-secondary/60 shrink-0"
                >
                  {isEnabled ? (
                    <>
                      <IconWorld className="h-3 w-3 text-emerald-600" />
                      <span>MCP Enabled</span>
                    </>
                  ) : (
                    <>
                      <IconLock className="h-3 w-3 text-amber-600" />
                      <span>Private</span>
                    </>
                  )}
                </button>
              </div>
            )
          })}
        </div>
      </div>

      {/* Active Tokens */}
      <div className="rounded-lg border border-border bg-card p-5 space-y-3">
        <h2 className="text-sm font-semibold">Active & Revoked Tokens</h2>
        {tokens.length === 0 ? (
          <p className="text-xs text-muted-foreground">No MCP tokens created yet.</p>
        ) : (
          <div className="space-y-2">
            {tokens.map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between rounded-md border border-border px-3 py-2.5 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="font-medium flex items-center gap-2">
                    <span>{t.name}</span>
                    <code className="text-muted-foreground">{t.tokenPrefix}…</code>
                    {t.revokedAt && <Badge variant="destructive">Revoked</Badge>}
                  </div>
                  <div className="text-muted-foreground">
                    Scopes: {t.scopes.join(', ')} · Spaces: {t.projectKeys.join(', ')}
                  </div>
                </div>
                {!t.revokedAt && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => revokeToken.mutate(t.id)}
                    title="Revoke token"
                  >
                    <IconTrash className="h-4 w-4 text-destructive" />
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* MCP Audit Log */}
      <div className="rounded-lg border border-border bg-card p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <IconShieldCheck className="h-4 w-4 text-primary" />
          MCP Tool Audit Log
        </div>
        {auditLogs.length === 0 ? (
          <p className="text-xs text-muted-foreground">No MCP tool calls logged yet.</p>
        ) : (
          <div className="space-y-1.5 max-h-72 overflow-y-auto">
            {auditLogs.map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between rounded border border-border px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-mono font-semibold">{log.toolName}</span>
                  {log.resourceUri && (
                    <span className="ml-2 text-muted-foreground font-mono">{log.resourceUri}</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={log.status === 'ok' ? 'secondary' : 'destructive'}>
                    {log.status}
                  </Badge>
                  <span className="text-muted-foreground">{log.createdAt.toLocaleString()}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
