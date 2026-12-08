import { useMemo, useState } from 'react'
import {
  IconBook,
  IconChevronDown,
  IconChevronRight,
  IconCircleCheck,
  IconClock,
  IconFileText,
  IconFolder,
  IconLayoutDashboard,
  IconLayoutSidebarLeftCollapse,
  IconLock,
  IconPlayerPlay,
  IconPlugConnected,
  IconPlus,
  IconSearch,
  IconSettings,
} from '@tabler/icons-react'
import { NavLink, useLocation, useNavigate } from 'react-router'
import { useActiveTimer } from '@/features/timesheet/hooks/use-active-timer'
import { useTimeEntriesByDateRange } from '@/features/timesheet/hooks/use-timesheet'
import {
  useCreateDocument,
  useDocuments,
  useIssues,
  useSpaceProjects,
} from '@/features/workspace/hooks/use-workspace'
import { buildDocumentTree } from '@/features/workspace/api/workspace-api'
import type { DocumentTreeNode } from '@/lib/types'

function SidebarDocNode({
  node,
  depth,
  activePath,
  onSelect,
  onCreateChild,
}: {
  node: DocumentTreeNode
  depth: number
  activePath: string
  onSelect: (id: string) => void
  onCreateChild: (parentId: string, projectId?: string) => void
}) {
  const [open, setOpen] = useState(depth === 0 && node.children.length > 0)
  const hasChildren = node.children.length > 0
  const isActive = activePath === `/docs/${node.id}`

  return (
    <div>
      <div
        onClick={() => onSelect(node.id)}
        style={{ paddingLeft: `${8 + depth * 10}px` }}
        className={[
          'group flex items-center gap-1.5 rounded-md pr-2 py-1 text-[13px] cursor-pointer transition-colors',
          isActive
            ? 'bg-secondary text-foreground font-medium'
            : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
        ].join(' ')}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              setOpen((prev) => !prev)
            }}
            className="h-4 w-4 flex items-center justify-center shrink-0 rounded hover:bg-background/60"
          >
            {open ? (
              <IconChevronDown className="h-3 w-3" />
            ) : (
              <IconChevronRight className="h-3 w-3" />
            )}
          </button>
        ) : (
          <span className="w-1 shrink-0" />
        )}

        {hasChildren ? (
          <IconFolder className="h-3.5 w-3.5 shrink-0 opacity-75" />
        ) : (
          <IconFileText className="h-3.5 w-3.5 shrink-0 opacity-75" />
        )}

        <span className="truncate flex-1">{node.title}</span>

        {hasChildren && (
          <span className="text-[10px] text-muted-foreground/80 tabular-nums">
            {node.children.length}
          </span>
        )}

        <button
          type="button"
          title="Add sub-page"
          onClick={(e) => {
            e.stopPropagation()
            onCreateChild(node.id, node.projectId)
          }}
          className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-background/80"
        >
          <IconPlus className="h-3 w-3" />
        </button>
      </div>

      {hasChildren && open && (
        <div>
          {node.children.map((child) => (
            <SidebarDocNode
              key={child.id}
              node={child}
              depth={depth + 1}
              activePath={activePath}
              onSelect={onSelect}
              onCreateChild={onCreateChild}
            />
          ))}
        </div>
      )}
    </div>
  )
}

interface SidebarProps {
  mobile?: boolean
  collapsed?: boolean
  onToggleCollapse?: () => void
  onNavigate?: () => void
}

export function Sidebar({
  mobile = false,
  collapsed = false,
  onToggleCollapse,
  onNavigate,
}: SidebarProps) {
  const { startTimer, activeTimer } = useActiveTimer()
  const navigate = useNavigate()
  const location = useLocation()

  const { data: projects = [] } = useSpaceProjects()
  const { data: documents = [] } = useDocuments()
  const { data: issues = [] } = useIssues()
  const createDoc = useCreateDocument()

  const [expandedProjects, setExpandedProjects] = useState<Record<string, boolean>>({})

  const go = (to: string) => {
    navigate(to)
    onNavigate?.()
  }

  const openIssuesCount = useMemo(
    () => issues.filter((i) => i.status !== 'done' && i.status !== 'cancelled').length,
    [issues]
  )

  const { projectTrees, personalTree, books, chapterCounts } = useMemo(() => {
    const bookIds = new Set(documents.filter((d) => d.docType === 'book').map((d) => d.id))
    const bookList = documents.filter((d) => d.docType === 'book')
    const chapters = new Map<string, number>()

    const byProject = new Map<string, typeof documents>()
    const personalDocs: typeof documents = []

    for (const doc of documents) {
      if (doc.parentId && bookIds.has(doc.parentId)) {
        chapters.set(doc.parentId, (chapters.get(doc.parentId) ?? 0) + 1)
        continue
      }
      if (doc.docType === 'book') continue

      if (doc.projectId) {
        const list = byProject.get(doc.projectId) ?? []
        list.push(doc)
        byProject.set(doc.projectId, list)
      } else {
        personalDocs.push(doc)
      }
    }

    const trees = new Map<string, DocumentTreeNode[]>()
    for (const [pid, docs] of byProject.entries()) {
      trees.set(pid, buildDocumentTree(docs))
    }

    return {
      projectTrees: trees,
      personalTree: buildDocumentTree(personalDocs),
      books: bookList,
      chapterCounts: chapters,
    }
  }, [documents])

  const todayRange = useMemo(() => {
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    const end = new Date()
    end.setHours(23, 59, 59, 999)
    return { start, end }
  }, [])

  const { data: todayEntries = [] } = useTimeEntriesByDateRange(todayRange)

  const todayTracked = useMemo(() => {
    let totalMinutes = todayEntries.reduce((acc, e) => acc + (Number(e.duration) || 0), 0)
    if (totalMinutes > 1440) totalMinutes = 1440
    const h = Math.floor(totalMinutes / 60)
    const m = Math.floor(totalMinutes % 60)
    return `${h}h ${m.toString().padStart(2, '0')}m`
  }, [todayEntries])

  const handleQuickCreateDoc = async (parentId?: string, projectId?: string) => {
    const created = await createDoc.mutateAsync({
      title: parentId ? 'Untitled Sub-page' : 'Untitled Page',
      projectId: projectId ?? null,
      parentId: parentId ?? null,
      docType: 'page',
      content: '',
    })
    if (projectId) {
      setExpandedProjects((prev) => ({ ...prev, [projectId]: true }))
    }
    go(`/docs/${created.id}`)
  }

  const triggerCommandPalette = () => {
    onNavigate?.()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }))
  }

  const toggleProject = (id: string) => {
    setExpandedProjects((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  if (!mobile && collapsed) {
    return (
      <aside className="hidden md:flex w-14 flex-col items-center border-r border-border bg-sidebar shrink-0 sticky top-0 h-screen py-3 justify-between select-none">
        <div className="flex flex-col items-center gap-2 w-full px-1.5">
          <button
            type="button"
            onClick={() => go('/')}
            title="TimeNotes"
            className="flex h-7 w-7 items-center justify-center rounded-md bg-foreground text-background text-xs font-bold"
          >
            T
          </button>

          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Expand sidebar (⌘B)"
              className="h-8 w-8 inline-flex items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <IconChevronRight className="h-4 w-4" />
            </button>
          )}

          <div className="w-6 border-t border-border my-1" />

          <button
            type="button"
            onClick={triggerCommandPalette}
            title="Search (⌘K)"
            className="h-8 w-8 inline-flex items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <IconSearch className="h-4 w-4" />
          </button>

          {[
            { to: '/issues', label: 'My tasks', icon: IconCircleCheck },
            { to: '/', label: 'Overview', icon: IconLayoutDashboard },
            { to: '/timesheet', label: 'Timesheet', icon: IconClock },
            { to: '/projects', label: 'Projects', icon: IconFolder },
            { to: '/books', label: 'Books', icon: IconBook },
            { to: '/docs', label: 'Docs', icon: IconFileText },
            { to: '/passwords', label: 'Passwords', icon: IconLock },
            { to: '/settings/mcp', label: 'Connect AI', icon: IconPlugConnected },
          ].map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              title={label}
              className={({ isActive }) =>
                [
                  'h-8 w-8 inline-flex items-center justify-center rounded-md transition-colors',
                  isActive
                    ? 'bg-secondary text-foreground'
                    : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
                ].join(' ')
              }
            >
              <Icon className="h-4 w-4" stroke={1.75} />
            </NavLink>
          ))}
        </div>

        <div
          title={`Tracked today: ${todayTracked}`}
          className="text-[10px] font-mono text-muted-foreground"
        >
          {todayTracked.split(' ')[0]}
        </div>
      </aside>
    )
  }

  const containerClass = mobile
    ? 'flex w-72 max-w-[85vw] flex-col bg-sidebar h-full select-none'
    : 'hidden md:flex w-64 flex-col border-r border-border bg-sidebar shrink-0 sticky top-0 h-screen select-none'

  return (
    <aside className={containerClass}>
      {/* Workspace Header */}
      <div className="h-12 px-4 flex items-center justify-between border-b border-border/70">
        <div onClick={() => go('/')} className="flex items-center gap-2.5 cursor-pointer">
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-foreground text-background text-xs font-bold">
            T
          </div>
          <span className="text-sm font-semibold tracking-tight text-foreground">TimeNotes</span>
        </div>
        <div className="flex items-center gap-1">
          {!activeTimer && (
            <button
              type="button"
              onClick={() => startTimer(undefined, '')}
              title="Start Focus Timer"
              className="h-7 w-7 inline-flex items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <IconPlayerPlay className="h-3.5 w-3.5" />
            </button>
          )}
          {!mobile && onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Collapse sidebar (⌘B)"
              className="h-7 w-7 inline-flex items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <IconLayoutSidebarLeftCollapse className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Notion-style Tree */}
      <div className="flex-1 overflow-y-auto px-2 py-3 space-y-5">
        {/* Global Shortcuts */}
        <div className="space-y-0.5">
          <button
            type="button"
            onClick={triggerCommandPalette}
            className="w-full flex items-center justify-between rounded-md px-2.5 py-1.5 text-[13px] text-muted-foreground hover:bg-secondary/60 hover:text-foreground transition-colors"
          >
            <span className="flex items-center gap-2">
              <IconSearch className="h-4 w-4" stroke={1.75} />
              <span>Search</span>
            </span>
            <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-background border border-border rounded">
              ⌘K
            </kbd>
          </button>

          <NavLink
            to="/issues"
            onClick={() => onNavigate?.()}
            className={({ isActive }) =>
              [
                'flex items-center justify-between rounded-md px-2.5 py-1.5 text-[13px] transition-colors',
                isActive
                  ? 'bg-secondary text-foreground font-medium'
                  : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
              ].join(' ')
            }
          >
            <span className="flex items-center gap-2">
              <IconCircleCheck className="h-4 w-4" stroke={1.75} />
              <span>My tasks</span>
            </span>
            {openIssuesCount > 0 && (
              <span className="text-[11px] tabular-nums text-muted-foreground">
                {openIssuesCount}
              </span>
            )}
          </NavLink>

          <NavLink
            to="/"
            end
            onClick={() => onNavigate?.()}
            className={({ isActive }) =>
              [
                'flex items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px] transition-colors',
                isActive
                  ? 'bg-secondary text-foreground font-medium'
                  : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
              ].join(' ')
            }
          >
            <IconLayoutDashboard className="h-4 w-4" stroke={1.75} />
            <span>Overview</span>
          </NavLink>

          <NavLink
            to="/timesheet"
            onClick={() => onNavigate?.()}
            className={({ isActive }) =>
              [
                'flex items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px] transition-colors',
                isActive
                  ? 'bg-secondary text-foreground font-medium'
                  : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
              ].join(' ')
            }
          >
            <IconClock className="h-4 w-4" stroke={1.75} />
            <span>Timesheet</span>
          </NavLink>

          <NavLink
            to="/projects"
            onClick={() => onNavigate?.()}
            className={({ isActive }) =>
              [
                'flex items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px] transition-colors',
                isActive
                  ? 'bg-secondary text-foreground font-medium'
                  : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
              ].join(' ')
            }
          >
            <IconFolder className="h-4 w-4" stroke={1.75} />
            <span>Projects</span>
          </NavLink>

          <NavLink
            to="/passwords"
            onClick={() => onNavigate?.()}
            className={({ isActive }) =>
              [
                'flex items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px] transition-colors',
                isActive
                  ? 'bg-secondary text-foreground font-medium'
                  : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
              ].join(' ')
            }
          >
            <IconLock className="h-4 w-4" stroke={1.75} />
            <span>Passwords</span>
          </NavLink>

          <NavLink
            to="/settings/mcp"
            onClick={() => onNavigate?.()}
            className={({ isActive }) =>
              [
                'flex items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px] transition-colors',
                isActive
                  ? 'bg-secondary text-foreground font-medium'
                  : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
              ].join(' ')
            }
          >
            <IconPlugConnected className="h-4 w-4" stroke={1.75} />
            <span>Connect AI</span>
          </NavLink>
        </div>

        {/* Projects / Spaces Hierarchy */}
        <div className="space-y-1">
          <div className="flex items-center justify-between px-2.5 text-[11px] font-medium text-muted-foreground">
            <button
              type="button"
              onClick={() => go('/projects')}
              className="hover:text-foreground transition-colors"
            >
              Projects
            </button>
            <button
              type="button"
              onClick={() => go('/projects')}
              title="Manage Projects"
              className="p-0.5 rounded hover:bg-secondary hover:text-foreground"
            >
              <IconSettings className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-0.5">
            {projects.map((project) => {
              const isExpanded = Boolean(expandedProjects[project.id])
              const tree = projectTrees.get(project.id) ?? []

              return (
                <div key={project.id}>
                  <div
                    onClick={() => toggleProject(project.id)}
                    className="group flex items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px] cursor-pointer text-foreground/90 hover:bg-secondary/60"
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: project.color || '#1e3a8a' }}
                    />
                    <span className="truncate flex-1 font-medium">{project.name}</span>
                    <button
                      type="button"
                      title="New page in project"
                      onClick={(e) => {
                        e.stopPropagation()
                        void handleQuickCreateDoc(undefined, project.id)
                      }}
                      className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-background/80 text-muted-foreground"
                    >
                      <IconPlus className="h-3 w-3" />
                    </button>
                    {isExpanded ? (
                      <IconChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    ) : (
                      <IconChevronRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    )}
                  </div>

                  {isExpanded && (
                    <div className="mt-0.5 space-y-0.5">
                      {tree.length === 0 ? (
                        <button
                          type="button"
                          onClick={() => void handleQuickCreateDoc(undefined, project.id)}
                          className="w-full flex items-center gap-2 rounded-md pl-7 pr-2 py-1 text-[12px] text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                        >
                          <IconPlus className="h-3 w-3 shrink-0 opacity-75" />
                          <span>New page</span>
                        </button>
                      ) : (
                        tree.map((node) => (
                          <SidebarDocNode
                            key={node.id}
                            node={node}
                            depth={1}
                            activePath={location.pathname}
                            onSelect={(id) => go(`/docs/${id}`)}
                            onCreateChild={(parentId) =>
                              void handleQuickCreateDoc(parentId, project.id)
                            }
                          />
                        ))
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {/* Dedicated Books (E-Reader) Section */}
        <div className="space-y-1">
          <div className="flex items-center justify-between px-2.5 text-[11px] font-medium text-muted-foreground">
            <button
              type="button"
              onClick={() => go('/books')}
              className="hover:text-foreground transition-colors"
            >
              Books
            </button>
            <button
              type="button"
              onClick={() => go('/books')}
              title="Open Books Library"
              className="p-0.5 rounded hover:bg-secondary hover:text-foreground"
            >
              <IconPlus className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-0.5">
            {books.length === 0 ? (
              <button
                type="button"
                onClick={() => go('/books')}
                className="w-full flex items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px] text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
              >
                <IconBook className="h-3.5 w-3.5 opacity-75" />
                <span>Open Library</span>
              </button>
            ) : (
              books.map((book) => {
                const isActive = location.pathname === `/books/${book.id}`
                const count = chapterCounts.get(book.id) ?? 0
                return (
                  <button
                    key={book.id}
                    type="button"
                    onClick={() => go(`/books/${book.id}`)}
                    className={[
                      'w-full flex items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px] transition-colors',
                      isActive
                        ? 'bg-secondary text-foreground font-medium'
                        : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
                    ].join(' ')}
                  >
                    <IconBook className="h-3.5 w-3.5 shrink-0 opacity-75" />
                    <span className="truncate flex-1 text-left">{book.title}</span>
                    {count > 0 && (
                      <span className="text-[10px] text-muted-foreground/80 tabular-nums">
                        {count}
                      </span>
                    )}
                  </button>
                )
              })
            )}
          </div>
        </div>

        {/* Personal / Unassigned Pages */}
        <div className="space-y-1">
          <div className="flex items-center justify-between px-2.5 text-[11px] font-medium text-muted-foreground">
            <span>Personal</span>
            <button
              type="button"
              onClick={() => void handleQuickCreateDoc()}
              title="New Personal Page"
              className="p-0.5 rounded hover:bg-secondary hover:text-foreground"
            >
              <IconPlus className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-0.5">
            {personalTree.map((node) => (
              <SidebarDocNode
                key={node.id}
                node={node}
                depth={0}
                activePath={location.pathname}
                onSelect={(id) => go(`/docs/${id}`)}
                onCreateChild={(parentId) => void handleQuickCreateDoc(parentId)}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Compact Today Tracked Footer */}
      <div className="px-3 py-2.5 border-t border-border/70 flex items-center justify-between text-xs">
        <span className="text-muted-foreground flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          Today
        </span>
        <span className="font-mono font-semibold tabular-nums text-foreground">{todayTracked}</span>
      </div>
    </aside>
  )
}
