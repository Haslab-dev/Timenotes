import { useMemo, useState } from 'react'
import {
  IconCheck,
  IconCopy,
  IconEdit,
  IconExternalLink,
  IconEye,
  IconEyeOff,
  IconKey,
  IconLock,
  IconPlus,
  IconSearch,
  IconShieldLock,
  IconTrash,
  IconX,
} from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  useCreatePassword,
  useDeletePassword,
  usePasswords,
  useUpdatePassword,
} from '@/features/workspace/hooks/use-workspace'
import type { PasswordEntry } from '@/lib/types'

function generateRandomPassword(length = 18): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*'
  const bytes = crypto.getRandomValues(new Uint8Array(length))
  return Array.from(bytes, (b) => chars[b % chars.length]).join('')
}

function normalizeUrl(raw?: string): string | null {
  if (!raw?.trim()) return null
  const trimmed = raw.trim()
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
}

export function PasswordManagerPage() {
  const { data: passwords = [], isLoading } = usePasswords()
  const createPassword = useCreatePassword()
  const updatePassword = useUpdatePassword()
  const deletePassword = useDeletePassword()

  const [search, setSearch] = useState('')
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showNewPassword, setShowNewPassword] = useState(false)

  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({})
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editUrl, setEditUrl] = useState('')
  const [editUsername, setEditUsername] = useState('')
  const [editPassword, setEditPassword] = useState('')
  const [showEditPassword, setShowEditPassword] = useState(false)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return passwords
    return passwords.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.url && p.url.toLowerCase().includes(q)) ||
        (p.username && p.username.toLowerCase().includes(q))
    )
  }, [passwords, search])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !password) return
    await createPassword.mutateAsync({
      name: name.trim(),
      url: url.trim() || undefined,
      username: username.trim() || undefined,
      password,
    })
    setName('')
    setUrl('')
    setUsername('')
    setPassword('')
    setShowNewPassword(false)
  }

  const startEdit = (entry: PasswordEntry) => {
    setEditingId(entry.id)
    setEditName(entry.name)
    setEditUrl(entry.url ?? '')
    setEditUsername(entry.username ?? '')
    setEditPassword(entry.password)
    setShowEditPassword(false)
  }

  const handleSaveEdit = async (id: string) => {
    if (!editName.trim() || !editPassword) return
    await updatePassword.mutateAsync({
      id,
      name: editName.trim(),
      url: editUrl.trim(),
      username: editUsername.trim(),
      password: editPassword,
    })
    setEditingId(null)
  }

  const handleDelete = async (entry: PasswordEntry) => {
    if (!confirm(`Delete password for "${entry.name}"?`)) return
    await deletePassword.mutateAsync(entry.id)
  }

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const handleCopy = async (id: string, value: string) => {
    await navigator.clipboard.writeText(value)
    setCopiedId(id)
    window.setTimeout(() => {
      setCopiedId((curr) => (curr === id ? null : curr))
    }, 1500)
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <IconShieldLock className="h-6 w-6 text-primary" />
            Password Manager
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Encrypted AES-GCM private vault. Strictly excluded from search indexing and MCP AI
            access.
          </p>
        </div>

        <Badge variant="outline" className="gap-1 text-xs">
          <IconLock className="h-3.5 w-3.5 text-emerald-600" />
          Private Vault
        </Badge>
      </div>

      {/* Add Password Form */}
      <form
        onSubmit={handleCreate}
        className="rounded-xl border border-border bg-card p-4 space-y-3"
      >
        <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Add Credential
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nama (e.g. Cloudflare Dashboard)"
            className="h-9 rounded-md border border-border bg-background px-3 text-sm outline-none focus:ring-1 focus:ring-primary"
            required
          />
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="Link / URL (e.g. https://dash.cloudflare.com)"
            className="h-9 rounded-md border border-border bg-background px-3 text-sm outline-none focus:ring-1 focus:ring-primary"
          />
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Username / Email (opsional)"
            className="h-9 rounded-md border border-border bg-background px-3 text-sm outline-none focus:ring-1 focus:ring-primary"
          />
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <input
                type={showNewPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="w-full h-9 rounded-md border border-border bg-background pl-3 pr-9 text-sm font-mono outline-none focus:ring-1 focus:ring-primary"
                required
              />
              <button
                type="button"
                onClick={() => setShowNewPassword((s) => !s)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                title={showNewPassword ? 'Hide password' : 'Show password'}
              >
                {showNewPassword ? (
                  <IconEyeOff className="h-4 w-4" />
                ) : (
                  <IconEye className="h-4 w-4" />
                )}
              </button>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 px-2.5 text-xs shrink-0"
              onClick={() => {
                setPassword(generateRandomPassword())
                setShowNewPassword(true)
              }}
              title="Generate strong password"
            >
              <IconKey className="h-3.5 w-3.5 mr-1" />
              Gen
            </Button>
          </div>
        </div>

        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={createPassword.isPending}>
            <IconPlus className="h-4 w-4 mr-1" />
            Save Password
          </Button>
        </div>
      </form>

      {/* Search */}
      <div className="relative">
        <IconSearch className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search saved credentials by name, link, or username..."
          className="w-full h-9 rounded-lg border border-border bg-card pl-9 pr-3 text-sm outline-none focus:ring-1 focus:ring-primary"
        />
      </div>

      {/* Saved Passwords List */}
      <div className="space-y-3">
        {isLoading ? (
          <div className="text-sm text-muted-foreground py-8 text-center">Loading vault…</div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card/50 p-10 text-center text-sm text-muted-foreground">
            {passwords.length === 0 ? 'No saved passwords yet.' : 'No matching credentials.'}
          </div>
        ) : (
          filtered.map((entry) => {
            const isRevealed = Boolean(revealedIds[entry.id])
            const isEditing = editingId === entry.id
            const href = normalizeUrl(entry.url)

            return (
              <div key={entry.id} className="rounded-xl border border-border bg-card p-4 space-y-3">
                {isEditing ? (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        placeholder="Nama"
                        className="h-8 rounded-md border border-border bg-background px-2.5 text-sm"
                      />
                      <input
                        value={editUrl}
                        onChange={(e) => setEditUrl(e.target.value)}
                        placeholder="Link / URL"
                        className="h-8 rounded-md border border-border bg-background px-2.5 text-sm"
                      />
                      <input
                        value={editUsername}
                        onChange={(e) => setEditUsername(e.target.value)}
                        placeholder="Username (opsional)"
                        className="h-8 rounded-md border border-border bg-background px-2.5 text-sm"
                      />
                      <div className="relative">
                        <input
                          type={showEditPassword ? 'text' : 'password'}
                          value={editPassword}
                          onChange={(e) => setEditPassword(e.target.value)}
                          placeholder="Password"
                          className="w-full h-8 rounded-md border border-border bg-background pl-2.5 pr-8 text-sm font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => setShowEditPassword((s) => !s)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground"
                        >
                          {showEditPassword ? (
                            <IconEyeOff className="h-3.5 w-3.5" />
                          ) : (
                            <IconEye className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex justify-end gap-2">
                      <Button
                        size="sm"
                        className="h-7 px-3 text-xs"
                        onClick={() => void handleSaveEdit(entry.id)}
                      >
                        <IconCheck className="h-3.5 w-3.5 mr-1" />
                        Save
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs"
                        onClick={() => setEditingId(null)}
                      >
                        <IconX className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-foreground flex items-center gap-2">
                          <span className="truncate">{entry.name}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground mt-0.5">
                          {entry.username && <span>{entry.username}</span>}
                          {href && (
                            <a
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-primary hover:underline truncate max-w-[260px]"
                            >
                              <span className="truncate">{entry.url}</span>
                              <IconExternalLink className="h-3 w-3 shrink-0" />
                            </a>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          onClick={() => startEdit(entry)}
                          title="Edit"
                        >
                          <IconEdit className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          onClick={() => void handleDelete(entry)}
                          title="Delete"
                        >
                          <IconTrash className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>

                    {/* Masked / Revealed Password Row + Copy */}
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/70 px-3 py-2">
                      <code className="text-xs sm:text-sm font-mono tracking-wider truncate select-all">
                        {isRevealed ? entry.password : '••••••••••••'}
                      </code>

                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          onClick={() => toggleReveal(entry.id)}
                          title={isRevealed ? 'Hide password' : 'Show password'}
                        >
                          {isRevealed ? (
                            <IconEyeOff className="h-4 w-4" />
                          ) : (
                            <IconEye className="h-4 w-4" />
                          )}
                        </Button>

                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          onClick={() => void handleCopy(entry.id, entry.password)}
                          title="Copy password"
                        >
                          {copiedId === entry.id ? (
                            <IconCheck className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <IconCopy className="h-4 w-4" />
                          )}
                        </Button>
                      </div>
                    </div>

                    {/* Timestamps */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground pt-1">
                      <span>Created: {entry.createdAt.toLocaleString()}</span>
                      <span>Updated: {entry.updatedAt.toLocaleString()}</span>
                    </div>
                  </>
                )}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
