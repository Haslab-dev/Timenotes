import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  IconArrowLeft,
  IconChevronLeft,
  IconChevronRight,
  IconEdit,
  IconEye,
  IconList,
  IconPlus,
  IconTypography,
  IconX,
} from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import {
  useCreateDocument,
  useDocument,
  useDocuments,
  useUpdateDocument,
} from '@/features/workspace/hooks/use-workspace'
import { NotionDocEditor } from '@/features/documents/components/notion-doc-editor'
import { estimateReadingMinutes, extractReadableMarkdown } from '../utils/blocks-to-markdown'

type ReaderTheme = 'paper' | 'sepia' | 'light' | 'dark'
type ReaderFont = 'serif' | 'sans'
type ReaderMode = 'scroll' | 'paged'

interface ReaderPrefs {
  theme: ReaderTheme
  font: ReaderFont
  fontSize: number
  mode: ReaderMode
}

const THEME_STYLES: Record<ReaderTheme, { bg: string; page: string; text: string; label: string }> =
  {
    paper: {
      bg: 'bg-[#F3EFE6]',
      page: 'bg-[#FAF7F0] border-[#E5DEC9]',
      text: 'text-[#2B2620]',
      label: 'Paper',
    },
    sepia: {
      bg: 'bg-[#EADEC9]',
      page: 'bg-[#F4ECD8] border-[#D9C8A9]',
      text: 'text-[#433422]',
      label: 'Sepia',
    },
    light: {
      bg: 'bg-zinc-100',
      page: 'bg-white border-zinc-200',
      text: 'text-zinc-900',
      label: 'Light',
    },
    dark: {
      bg: 'bg-[#0E0E10]',
      page: 'bg-[#18181B] border-zinc-800',
      text: 'text-zinc-200',
      label: 'Dark',
    },
  }

const PREFS_KEY = 'timenotes_ereader_prefs'

function loadPrefs(): ReaderPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ReaderPrefs>
      return {
        theme: parsed.theme ?? 'paper',
        font: parsed.font ?? 'serif',
        fontSize: parsed.fontSize ?? 18,
        mode: parsed.mode ?? 'scroll',
      }
    }
  } catch {
    // ignore
  }
  return { theme: 'paper', font: 'serif', fontSize: 18, mode: 'scroll' }
}

export function BookEReaderPage() {
  const { id: bookId } = useParams<{ id: string }>()
  const navigate = useNavigate()

  const { data: book, isLoading: bookLoading } = useDocument(bookId)
  const { data: allDocs = [] } = useDocuments()
  const createDoc = useCreateDocument()
  const updateDoc = useUpdateDocument()

  const [prefs, setPrefs] = useState<ReaderPrefs>(loadPrefs)
  const [showAppearance, setShowAppearance] = useState(false)
  const [showToc, setShowToc] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [activeChapterIdx, setActiveChapterIdx] = useState(0)

  const [draftTitle, setDraftTitle] = useState('')
  const [draftContent, setDraftContent] = useState('')
  const [draftBlocksJson, setDraftBlocksJson] = useState<string | undefined>(undefined)
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle')

  const isDirtyRef = useRef(false)
  const autoSaveTimerRef = useRef<number | null>(null)
  const chapterRefs = useRef<Record<number, HTMLElement | null>>({})
  const latestDraftRef = useRef<{
    chapterId: string
    title: string
    content: string
    blocksJson?: string
  } | null>(null)

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
    } catch {
      // ignore
    }
  }, [prefs])

  const chapters = useMemo(() => {
    if (!bookId) return []
    const children = allDocs
      .filter((d) => d.parentId === bookId)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.getTime() - b.createdAt.getTime())
    if (children.length > 0) return children
    return book ? [book] : []
  }, [allDocs, bookId, book])

  const safeIdx = Math.min(activeChapterIdx, Math.max(0, chapters.length - 1))
  const currentChapter = chapters[safeIdx]

  useEffect(() => {
    if (currentChapter) {
      setDraftTitle(currentChapter.title)
      setDraftContent(currentChapter.content)
      setDraftBlocksJson(currentChapter.blocksJson)
      isDirtyRef.current = false
      setSaveStatus('idle')
      latestDraftRef.current = {
        chapterId: currentChapter.id,
        title: currentChapter.title,
        content: currentChapter.content,
        blocksJson: currentChapter.blocksJson,
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentChapter?.id])

  // Keyboard chapter navigation in Paged Read mode
  useEffect(() => {
    if (isEditing || prefs.mode !== 'paged') return
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.key === 'ArrowRight' && safeIdx < chapters.length - 1) {
        setActiveChapterIdx(safeIdx + 1)
        window.scrollTo({ top: 0, behavior: 'smooth' })
      } else if (e.key === 'ArrowLeft' && safeIdx > 0) {
        setActiveChapterIdx(safeIdx - 1)
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isEditing, prefs.mode, safeIdx, chapters.length])

  const readableMarkdown = useMemo(() => {
    if (!currentChapter) return ''
    return extractReadableMarkdown(currentChapter.content, currentChapter.blocksJson)
  }, [currentChapter])

  const chapterMarkdowns = useMemo(
    () => chapters.map((ch) => extractReadableMarkdown(ch.content, ch.blocksJson)),
    [chapters]
  )

  const readMinutes = useMemo(() => estimateReadingMinutes(readableMarkdown), [readableMarkdown])

  const flushPendingSave = useCallback(async () => {
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current)
      autoSaveTimerRef.current = null
    }
    if (!isDirtyRef.current || !latestDraftRef.current) return
    const payload = latestDraftRef.current
    isDirtyRef.current = false
    setSaveStatus('saving')
    await updateDoc.mutateAsync({
      id: payload.chapterId,
      title: payload.title.trim() || 'Untitled Chapter',
      content: payload.content,
      blocksJson: payload.blocksJson ?? null,
    })
    setSaveStatus('saved')
  }, [updateDoc])

  const scheduleAutoSave = useCallback(() => {
    isDirtyRef.current = true
    setSaveStatus('idle')
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current)
    }
    autoSaveTimerRef.current = window.setTimeout(() => {
      void flushPendingSave()
    }, 900)
  }, [flushPendingSave])

  useEffect(() => {
    return () => {
      if (autoSaveTimerRef.current !== null) {
        window.clearTimeout(autoSaveTimerRef.current)
      }
    }
  }, [])

  const switchChapter = useCallback(
    async (nextIdx: number, exitEdit = false) => {
      await flushPendingSave()
      setActiveChapterIdx(nextIdx)
      if (exitEdit) setIsEditing(false)
      if (prefs.mode === 'scroll') {
        window.setTimeout(() => {
          chapterRefs.current[nextIdx]?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }, 50)
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }
    },
    [flushPendingSave, prefs.mode]
  )

  const handleEditorChange = useCallback(
    (payload: { blocksJson: string; markdown: string }) => {
      setDraftBlocksJson(payload.blocksJson)
      setDraftContent(payload.markdown)
      if (currentChapter) {
        latestDraftRef.current = {
          chapterId: currentChapter.id,
          title: latestDraftRef.current?.title ?? currentChapter.title,
          content: payload.markdown,
          blocksJson: payload.blocksJson,
        }
        scheduleAutoSave()
      }
    },
    [currentChapter, scheduleAutoSave]
  )

  const handleSaveChapter = async () => {
    await flushPendingSave()
    setIsEditing(false)
  }

  const handleAddChapter = async () => {
    if (!book) return
    await flushPendingSave()
    const nextOrder = Math.max(0, ...chapters.map((c) => c.sortOrder)) + 1
    await createDoc.mutateAsync({
      title: `Chapter ${chapters.length + 1}`,
      projectId: book.projectId ?? null,
      parentId: book.id,
      docType: 'page',
      content: `# Chapter ${chapters.length + 1}\n\n`,
      sortOrder: nextOrder,
      mcpVisibility: book.mcpVisibility,
    })
    setActiveChapterIdx(chapters.length)
    setShowToc(false)
    setIsEditing(true)
  }

  if (bookLoading) {
    return <div className="py-12 text-center text-sm text-muted-foreground">Opening book…</div>
  }

  if (!book) {
    return (
      <div className="py-12 text-center space-y-3">
        <div className="text-sm text-muted-foreground">Book not found.</div>
        <Button size="sm" variant="outline" onClick={() => navigate('/books')}>
          Back to Library
        </Button>
      </div>
    )
  }

  const theme = THEME_STYLES[prefs.theme]
  const progressPct =
    prefs.mode === 'scroll'
      ? 100
      : chapters.length > 0
        ? ((safeIdx + 1) / chapters.length) * 100
        : 100

  return (
    <div
      className={`-mx-4 sm:-mx-8 -mt-6 min-h-[calc(100vh-3.5rem)] flex flex-col ${theme.bg} ${theme.text} transition-colors`}
    >
      {/* Reading Progress Bar */}
      <div className="h-0.5 w-full bg-black/10 dark:bg-white/10">
        <div
          className="h-full bg-primary transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Top Reader Toolbar */}
      <header className="sticky top-14 z-20 px-3 sm:px-6 h-12 border-b border-black/10 dark:border-white/10 backdrop-blur-md bg-inherit/90 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/books')}
            className="inline-flex items-center gap-1 h-8 px-2 rounded-md text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
          >
            <IconArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Library</span>
          </button>

          <button
            type="button"
            onClick={() => setShowToc(true)}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10 min-w-0"
          >
            <IconList className="h-4 w-4 shrink-0" />
            <span className="truncate font-semibold">{book.title}</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 relative">
          <button
            type="button"
            onClick={handleAddChapter}
            className="inline-flex items-center gap-1 h-8 px-2 rounded-md text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10"
            title="Add Chapter"
          >
            <IconPlus className="h-4 w-4" />
            <span className="text-[11px] sm:text-xs">Chapter</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAppearance((s) => !s)}
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10"
            title="Reader Typography, Mode & Theme"
          >
            <IconTypography className="h-4 w-4" />
            <span className="hidden sm:inline">Aa</span>
          </button>

          {isEditing && saveStatus !== 'idle' && (
            <span className="text-[11px] opacity-60 px-1.5">
              {saveStatus === 'saving' ? 'Saving…' : 'Saved'}
            </span>
          )}

          {isEditing ? (
            <Button size="sm" className="h-8 px-3 text-xs" onClick={handleSaveChapter}>
              <IconEye className="h-3.5 w-3.5 mr-1" />
              Save & Read
            </Button>
          ) : (
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md text-xs font-medium hover:bg-black/5 dark:hover:bg-white/10"
            >
              <IconEdit className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Edit</span>
            </button>
          )}

          {/* Appearance & Reading Mode Popover */}
          {showAppearance && (
            <div className="absolute right-0 top-10 w-64 rounded-xl border border-border bg-card text-foreground shadow-xl p-4 space-y-4 z-30">
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Reading Mode
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['scroll', 'Continuous Scroll'],
                      ['paged', 'Per Chapter'],
                    ] as const
                  ).map(([m, label]) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPrefs((p) => ({ ...p, mode: m }))}
                      className={[
                        'py-1.5 rounded-md text-[11px] border',
                        prefs.mode === m
                          ? 'border-primary bg-primary/10 font-semibold'
                          : 'border-border',
                      ].join(' ')}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Paper Theme
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(Object.keys(THEME_STYLES) as ReaderTheme[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setPrefs((p) => ({ ...p, theme: t }))}
                      className={[
                        'py-1.5 rounded-md text-[11px] font-medium border',
                        prefs.theme === t ? 'border-primary ring-1 ring-primary' : 'border-border',
                        THEME_STYLES[t].page,
                        THEME_STYLES[t].text,
                      ].join(' ')}
                    >
                      {THEME_STYLES[t].label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Typeface
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['serif', 'sans'] as ReaderFont[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setPrefs((p) => ({ ...p, font: f }))}
                      className={[
                        'py-1.5 rounded-md text-xs border capitalize',
                        f === 'serif' ? 'font-serif' : 'font-sans',
                        prefs.font === f
                          ? 'border-primary bg-primary/10 font-semibold'
                          : 'border-border',
                      ].join(' ')}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <span>Font Size</span>
                  <span>{prefs.fontSize}px</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setPrefs((p) => ({ ...p, fontSize: Math.max(15, p.fontSize - 1) }))
                    }
                    className="flex-1 py-1 rounded border border-border text-xs font-medium hover:bg-secondary"
                  >
                    A-
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPrefs((p) => ({ ...p, fontSize: Math.min(22, p.fontSize + 1) }))
                    }
                    className="flex-1 py-1 rounded border border-border text-xs font-medium hover:bg-secondary"
                  >
                    A+
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Main E-Reader Page Canvas */}
      <main className="flex-1 px-3 sm:px-8 py-6 sm:py-10 flex justify-center">
        <article
          className={`w-full max-w-2xl rounded-2xl border shadow-sm px-6 sm:px-14 py-8 sm:py-14 flex flex-col justify-between gap-10 ${theme.page}`}
        >
          {isEditing && currentChapter ? (
            <div className="space-y-6">
              <div className="space-y-2 border-b border-current/10 pb-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs opacity-60 font-sans">
                  <span>
                    {currentChapter.docKey ? `${currentChapter.docKey} · ` : ''}
                    Chapter {safeIdx + 1} of {chapters.length}
                  </span>
                  <span>
                    Created {currentChapter.createdAt.toLocaleDateString()} · Updated{' '}
                    {currentChapter.updatedAt.toLocaleDateString()}
                  </span>
                </div>

                <input
                  value={draftTitle}
                  onChange={(e) => {
                    const nextTitle = e.target.value
                    setDraftTitle(nextTitle)
                    latestDraftRef.current = {
                      chapterId: currentChapter.id,
                      title: nextTitle,
                      content: latestDraftRef.current?.content ?? draftContent,
                      blocksJson: latestDraftRef.current?.blocksJson ?? draftBlocksJson,
                    }
                    scheduleAutoSave()
                  }}
                  className="w-full text-2xl sm:text-3xl font-bold bg-transparent outline-none"
                />
              </div>

              <div className="text-foreground bg-white rounded-lg p-3">
                <NotionDocEditor
                  docId={currentChapter.id}
                  initialBlocksJson={currentChapter.blocksJson}
                  initialMarkdown={readableMarkdown}
                  onChange={handleEditorChange}
                />
              </div>
            </div>
          ) : prefs.mode === 'scroll' ? (
            /* Continuous Scroll Mode (Default) */
            <div className="space-y-14">
              {chapters.map((ch, idx) => {
                const md = chapterMarkdowns[idx] || ''
                const mins = estimateReadingMinutes(md)
                return (
                  <section
                    key={ch.id}
                    ref={(el) => {
                      chapterRefs.current[idx] = el
                    }}
                    className="space-y-6 scroll-mt-28 border-b border-current/10 pb-12 last:border-b-0 last:pb-0"
                  >
                    <div className="space-y-2 border-b border-current/10 pb-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs opacity-60 font-sans">
                        <span>
                          {ch.docKey ? `${ch.docKey} · ` : ''}
                          Chapter {idx + 1} of {chapters.length}
                        </span>
                        <div className="flex items-center gap-2">
                          <span>
                            {mins} min read · Created {ch.createdAt.toLocaleDateString()} · Updated{' '}
                            {ch.updatedAt.toLocaleDateString()}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveChapterIdx(idx)
                              setIsEditing(true)
                            }}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10"
                            title="Edit this chapter"
                          >
                            <IconEdit className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <h1
                        className={[
                          'text-2xl sm:text-3xl font-bold tracking-tight leading-snug',
                          prefs.font === 'serif' ? 'font-serif' : 'font-sans',
                        ].join(' ')}
                      >
                        {ch.title}
                      </h1>
                    </div>

                    <div
                      style={{ fontSize: `${prefs.fontSize}px`, lineHeight: 1.75 }}
                      className={[
                        'prose max-w-none prose-headings:tracking-tight prose-p:my-4 prose-img:rounded-lg',
                        prefs.theme === 'dark' ? 'prose-invert' : '',
                        prefs.font === 'serif' ? 'font-serif' : 'font-sans',
                      ].join(' ')}
                    >
                      {md.trim() ? (
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{md}</ReactMarkdown>
                      ) : (
                        <p className="opacity-50 italic text-base">
                          This chapter is empty. Click Edit to start writing.
                        </p>
                      )}
                    </div>
                  </section>
                )
              })}
            </div>
          ) : currentChapter ? (
            /* Per-Chapter Paged Mode */
            <div className="space-y-6">
              <div className="space-y-2 border-b border-current/10 pb-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs opacity-60 font-sans">
                  <span>
                    {currentChapter.docKey ? `${currentChapter.docKey} · ` : ''}
                    Chapter {safeIdx + 1} of {chapters.length}
                  </span>
                  <span>
                    {readMinutes} min read · Created {currentChapter.createdAt.toLocaleDateString()}{' '}
                    · Updated {currentChapter.updatedAt.toLocaleDateString()}
                  </span>
                </div>

                <h1
                  className={[
                    'text-2xl sm:text-3xl font-bold tracking-tight leading-snug',
                    prefs.font === 'serif' ? 'font-serif' : 'font-sans',
                  ].join(' ')}
                >
                  {currentChapter.title}
                </h1>
              </div>

              <div
                style={{ fontSize: `${prefs.fontSize}px`, lineHeight: 1.75 }}
                className={[
                  'prose max-w-none prose-headings:tracking-tight prose-p:my-4 prose-img:rounded-lg',
                  prefs.theme === 'dark' ? 'prose-invert' : '',
                  prefs.font === 'serif' ? 'font-serif' : 'font-sans',
                ].join(' ')}
              >
                {readableMarkdown.trim() ? (
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{readableMarkdown}</ReactMarkdown>
                ) : (
                  <p className="opacity-50 italic text-base">
                    This chapter is empty. Click Edit to start writing.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="py-12 text-center opacity-60">No chapters yet.</div>
          )}

          {/* Bottom Chapter Pagination (Paged Mode or Editing) */}
          {(prefs.mode === 'paged' || isEditing) && (
            <footer className="pt-6 border-t border-current/10 flex items-center justify-between gap-2 font-sans text-xs">
              <button
                type="button"
                disabled={safeIdx <= 0}
                onClick={() => void switchChapter(safeIdx - 1)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-current/15 disabled:opacity-30 hover:bg-black/5 dark:hover:bg-white/10"
              >
                <IconChevronLeft className="h-4 w-4" />
                Previous
              </button>

              <span className="opacity-60 tabular-nums">
                {safeIdx + 1} / {chapters.length}
              </span>

              <button
                type="button"
                disabled={safeIdx >= chapters.length - 1}
                onClick={() => void switchChapter(safeIdx + 1)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-current/15 disabled:opacity-30 hover:bg-black/5 dark:hover:bg-white/10"
              >
                Next
                <IconChevronRight className="h-4 w-4" />
              </button>
            </footer>
          )}
        </article>
      </main>

      {/* Table of Contents Slide-Over Drawer */}
      {showToc && (
        <div
          onClick={() => setShowToc(false)}
          className="fixed inset-0 z-50 flex bg-black/30 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-72 max-w-[85vw] bg-card text-foreground h-dvh border-r border-border p-4 pb-8 flex flex-col gap-3 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="font-semibold text-sm truncate">{book.title}</div>
              <button
                type="button"
                onClick={() => setShowToc(false)}
                className="p-1 rounded hover:bg-secondary"
              >
                <IconX className="h-4 w-4" />
              </button>
            </div>

            <Button
              size="sm"
              variant="outline"
              className="w-full shrink-0"
              onClick={handleAddChapter}
            >
              <IconPlus className="h-4 w-4 mr-1.5" />
              Add Chapter
            </Button>

            <div className="flex-1 overflow-y-auto space-y-1">
              {chapters.map((ch, idx) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    void switchChapter(idx, true)
                    setShowToc(false)
                  }}
                  className={[
                    'w-full text-left px-3 py-2 rounded-md text-xs flex items-center gap-2 transition-colors',
                    idx === safeIdx
                      ? 'bg-primary text-primary-foreground font-medium'
                      : 'hover:bg-secondary/70 text-foreground',
                  ].join(' ')}
                >
                  <span className="opacity-60 font-mono w-4 shrink-0">{idx + 1}.</span>
                  <span className="truncate">{ch.title}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
