import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { IconBook, IconBook2, IconChevronRight, IconPlus } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  useCreateDocument,
  useDocuments,
  useSpaceProjects,
} from '@/features/workspace/hooks/use-workspace'

export function BooksLibraryPage() {
  const navigate = useNavigate()
  const { data: allDocs = [], isLoading } = useDocuments()
  const { data: projects = [] } = useSpaceProjects()
  const createDoc = useCreateDocument()

  const [newTitle, setNewTitle] = useState('')
  const [newProjectId, setNewProjectId] = useState('')
  const [showCreate, setShowCreate] = useState(false)

  const books = useMemo(() => allDocs.filter((d) => d.docType === 'book'), [allDocs])

  const chapterCountByBook = useMemo(() => {
    const counts = new Map<string, number>()
    for (const doc of allDocs) {
      if (doc.parentId) {
        counts.set(doc.parentId, (counts.get(doc.parentId) ?? 0) + 1)
      }
    }
    return counts
  }, [allDocs])

  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects])

  const handleCreateBook = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newTitle.trim()) return
    const createdBook = await createDoc.mutateAsync({
      title: newTitle.trim(),
      projectId: newProjectId || null,
      docType: 'book',
      content: '',
      mcpVisibility: 'private',
    })
    await createDoc.mutateAsync({
      title: 'Chapter 1',
      projectId: newProjectId || null,
      parentId: createdBook.id,
      docType: 'page',
      content: '# Chapter 1\n\nStart writing...',
      mcpVisibility: 'private',
    })
    setNewTitle('')
    setShowCreate(false)
    navigate(`/books/${createdBook.id}`)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <IconBook2 className="h-6 w-6 text-primary" />
            Books & E-Reader
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Long-form reading mode with paper themes, typography controls, and chapter navigation.
          </p>
        </div>

        <Button size="sm" onClick={() => setShowCreate((s) => !s)}>
          <IconPlus className="h-4 w-4 mr-1.5" />
          New Book
        </Button>
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreateBook}
          className="rounded-xl border border-border bg-card p-4 flex flex-col sm:flex-row gap-2.5"
        >
          <input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Book title (e.g. System Architecture Handbook)..."
            className="flex-1 h-9 rounded-md border border-border bg-background px-3 text-sm outline-none focus:ring-1 focus:ring-primary"
          />
          <select
            value={newProjectId}
            onChange={(e) => setNewProjectId(e.target.value)}
            className="h-9 rounded-md border border-border bg-background px-2.5 text-xs"
          >
            <option value="">Personal Shelf</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                [{p.projectKey}] {p.name}
              </option>
            ))}
          </select>
          <Button type="submit" size="sm" disabled={createDoc.isPending}>
            Create Book
          </Button>
        </form>
      )}

      {isLoading ? (
        <div className="text-sm text-muted-foreground py-8">Loading library…</div>
      ) : books.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card/50 p-10 text-center space-y-3">
          <IconBook className="h-10 w-10 mx-auto text-muted-foreground/50" />
          <div className="text-base font-semibold">Your bookshelf is empty</div>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            Create a Book to organize multi-chapter guides, service manuals, or study notes in a
            distraction-free e-reader.
          </p>
          <Button size="sm" onClick={() => setShowCreate(true)}>
            <IconPlus className="h-4 w-4 mr-1.5" />
            Create First Book
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {books.map((book) => {
            const chapters = chapterCountByBook.get(book.id) ?? 0
            const project = book.projectId ? projectById.get(book.projectId) : undefined

            return (
              <div
                key={book.id}
                onClick={() => navigate(`/books/${book.id}`)}
                className="group relative rounded-xl border border-border bg-[#FAF7F0] dark:bg-card overflow-hidden cursor-pointer hover:shadow-md hover:border-primary/40 transition-all flex"
              >
                {/* Book Spine Accent */}
                <div
                  className="w-2.5 shrink-0"
                  style={{ backgroundColor: project?.color || '#334e8c' }}
                />

                <div className="flex-1 p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="secondary" className="text-[10px]">
                        {chapters} {chapters === 1 ? 'chapter' : 'chapters'}
                      </Badge>
                      {project && (
                        <span className="text-[11px] font-mono text-muted-foreground">
                          {project.projectKey}
                        </span>
                      )}
                    </div>
                    <h2 className="text-lg font-serif font-semibold tracking-tight text-foreground group-hover:text-primary transition-colors line-clamp-2">
                      {book.title}
                    </h2>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-2 border-t border-border/60">
                    <span>
                      {book.createdAt.toLocaleDateString()} · Upd{' '}
                      {book.updatedAt.toLocaleDateString()}
                    </span>
                    <span className="inline-flex items-center font-medium text-primary">
                      Read
                      <IconChevronRight className="h-3.5 w-3.5 ml-0.5" />
                    </span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
