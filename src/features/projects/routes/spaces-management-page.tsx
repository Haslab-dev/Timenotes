import { useState } from 'react'
import {
  IconArrowDown,
  IconArrowUp,
  IconCheck,
  IconEdit,
  IconFolder,
  IconLock,
  IconPlus,
  IconTrash,
  IconWorld,
  IconX,
} from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  useCreateSpaceProject,
  useDeleteSpaceProject,
  useReorderSpaceProjects,
  useSpaceProjects,
  useUpdateSpaceProject,
} from '@/features/workspace/hooks/use-workspace'
import { PROJECT_COLORS, type McpVisibility, type SpaceProject } from '@/lib/types'

export function SpacesManagementPage() {
  const { data: projects = [], isLoading } = useSpaceProjects()
  const createProject = useCreateSpaceProject()
  const updateProject = useUpdateSpaceProject()
  const deleteProject = useDeleteSpaceProject()
  const reorderProjects = useReorderSpaceProjects()

  const [newName, setNewName] = useState('')
  const [newKey, setNewKey] = useState('')
  const [newColor, setNewColor] = useState<string>(PROJECT_COLORS[0])
  const [newDesc, setNewDesc] = useState('')

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editKey, setEditKey] = useState('')
  const [editColor, setEditColor] = useState<string>(PROJECT_COLORS[0])
  const [editDesc, setEditDesc] = useState('')

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newName.trim() || !newKey.trim()) return
    await createProject.mutateAsync({
      name: newName.trim(),
      projectKey: newKey.trim().toUpperCase(),
      description: newDesc.trim() || undefined,
      color: newColor,
      mcpVisibility: 'private',
    })
    setNewName('')
    setNewKey('')
    setNewDesc('')
  }

  const startEdit = (p: SpaceProject) => {
    setEditingId(p.id)
    setEditName(p.name)
    setEditKey(p.projectKey)
    setEditColor(p.color)
    setEditDesc(p.description ?? '')
  }

  const saveEdit = async (id: string) => {
    if (!editName.trim() || !editKey.trim()) return
    await updateProject.mutateAsync({
      id,
      name: editName.trim(),
      projectKey: editKey.trim().toUpperCase(),
      description: editDesc.trim(),
      color: editColor,
    })
    setEditingId(null)
  }

  const handleDelete = async (p: SpaceProject) => {
    if (!confirm(`Delete project "${p.name}" (${p.projectKey})?`)) return
    await deleteProject.mutateAsync(p.id)
  }

  const handleMove = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction
    if (targetIndex < 0 || targetIndex >= projects.length) return
    const next = [...projects]
    const [moved] = next.splice(index, 1)
    next.splice(targetIndex, 0, moved)
    await reorderProjects.mutateAsync(next.map((p) => p.id))
  }

  const toggleMcp = (p: SpaceProject) => {
    const next: McpVisibility = p.mcpVisibility === 'mcp_enabled' ? 'private' : 'mcp_enabled'
    updateProject.mutate({ id: p.id, mcpVisibility: next })
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <IconFolder className="h-6 w-6 text-primary" />
          Project Management
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Create, edit, delete, reorder projects (for sidebar order), and manage MCP visibility.
        </p>
      </div>

      {/* Create New Project */}
      <form
        onSubmit={handleCreate}
        className="rounded-xl border border-border bg-card p-4 space-y-3"
      >
        <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          New Project
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_110px_auto] gap-2.5">
          <input
            value={newName}
            onChange={(e) => {
              const val = e.target.value
              setNewName(val)
              if (!newKey) {
                setNewKey(
                  val
                    .toUpperCase()
                    .replace(/[^A-Z0-9]/g, '')
                    .slice(0, 4)
                )
              }
            }}
            placeholder="Project name (e.g. Hasdev)"
            className="h-9 rounded-md border border-border bg-background px-3 text-sm outline-none focus:ring-1 focus:ring-primary"
          />
          <input
            value={newKey}
            onChange={(e) => setNewKey(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            placeholder="KEY"
            maxLength={8}
            className="h-9 rounded-md border border-border bg-background px-3 text-sm font-mono uppercase outline-none focus:ring-1 focus:ring-primary"
          />
          <Button type="submit" size="sm" className="h-9" disabled={createProject.isPending}>
            <IconPlus className="h-4 w-4 mr-1" />
            Add Project
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Optional description..."
            className="flex-1 min-w-[200px] h-8 rounded-md border border-border bg-background px-3 text-xs outline-none focus:ring-1 focus:ring-primary"
          />
          <div className="flex items-center gap-1.5">
            {PROJECT_COLORS.slice(0, 7).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setNewColor(c)}
                className={[
                  'h-5 w-5 rounded-full border transition-transform',
                  newColor === c ? 'scale-110 ring-2 ring-offset-1 ring-primary' : 'border-border',
                ].join(' ')}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>
      </form>

      {/* Projects List with Edit, Delete, Move Up/Down */}
      <div className="rounded-xl border border-border bg-card divide-y divide-border">
        {isLoading ? (
          <div className="p-6 text-sm text-muted-foreground">Loading projects…</div>
        ) : projects.length === 0 ? (
          <div className="p-6 text-sm text-muted-foreground">No projects yet.</div>
        ) : (
          projects.map((p, idx) => {
            const isEditing = editingId === p.id
            const isMcp = p.mcpVisibility === 'mcp_enabled'

            return (
              <div key={p.id} className="p-4 flex flex-col gap-3">
                {isEditing ? (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_110px] gap-2">
                      <input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="h-8 rounded-md border border-border bg-background px-2.5 text-sm"
                      />
                      <input
                        value={editKey}
                        onChange={(e) =>
                          setEditKey(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                        }
                        maxLength={8}
                        className="h-8 rounded-md border border-border bg-background px-2.5 text-sm font-mono uppercase"
                      />
                    </div>
                    <input
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      placeholder="Description..."
                      className="w-full h-8 rounded-md border border-border bg-background px-2.5 text-xs"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {PROJECT_COLORS.slice(0, 7).map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setEditColor(c)}
                            className={[
                              'h-5 w-5 rounded-full border',
                              editColor === c
                                ? 'ring-2 ring-offset-1 ring-primary'
                                : 'border-border',
                            ].join(' ')}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          className="h-7 px-2.5 text-xs"
                          onClick={() => void saveEdit(p.id)}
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
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="h-3.5 w-3.5 rounded-xs shrink-0"
                        style={{ backgroundColor: p.color }}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm truncate">{p.name}</span>
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {p.projectKey}
                          </Badge>
                        </div>
                        {p.description && (
                          <p className="text-xs text-muted-foreground truncate mt-0.5">
                            {p.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleMcp(p)}
                        className="inline-flex items-center gap-1 h-7 px-2 rounded border border-border text-[11px] hover:bg-secondary/60"
                      >
                        {isMcp ? (
                          <>
                            <IconWorld className="h-3 w-3 text-emerald-600" />
                            <span>MCP</span>
                          </>
                        ) : (
                          <>
                            <IconLock className="h-3 w-3 text-amber-600" />
                            <span>Private</span>
                          </>
                        )}
                      </button>

                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        disabled={idx === 0 || reorderProjects.isPending}
                        onClick={() => void handleMove(idx, -1)}
                        title="Move Up"
                      >
                        <IconArrowUp className="h-3.5 w-3.5" />
                      </Button>

                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        disabled={idx === projects.length - 1 || reorderProjects.isPending}
                        onClick={() => void handleMove(idx, 1)}
                        title="Move Down"
                      >
                        <IconArrowDown className="h-3.5 w-3.5" />
                      </Button>

                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        onClick={() => startEdit(p)}
                        title="Edit Project"
                      >
                        <IconEdit className="h-3.5 w-3.5" />
                      </Button>

                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        onClick={() => void handleDelete(p)}
                        title="Delete Project"
                      >
                        <IconTrash className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
