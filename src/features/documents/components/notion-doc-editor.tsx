import { type PartialBlock } from '@blocknote/core'
import { BlockNoteView } from '@blocknote/mantine'
import '@blocknote/mantine/style.css'
import { useCreateBlockNote } from '@blocknote/react'
import { useCallback, useEffect, useRef } from 'react'
import { d1Api } from '@/lib/api/d1-client'

interface NotionDocEditorProps {
  docId: string
  initialBlocksJson?: string
  initialMarkdown: string
  editable?: boolean
  onChange: (payload: { blocksJson: string; markdown: string }) => void
}

function parseBlocks(raw?: string): PartialBlock[] | undefined {
  if (!raw) return undefined
  try {
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as PartialBlock[]
    }
  } catch {
    // fallback to markdown
  }
  return undefined
}

export function NotionDocEditor({
  docId,
  initialBlocksJson,
  initialMarkdown,
  editable = true,
  onChange,
}: NotionDocEditorProps) {
  const timerRef = useRef<number | null>(null)
  const hydratedDocIdRef = useRef<string | null>(null)

  const uploadFile = useCallback(async (file: File) => {
    const form = new FormData()
    form.append('file', file)
    const res = await d1Api.post<{ url: string }>('/uploads', form)
    return res.url
  }, [])

  const editor = useCreateBlockNote({
    initialContent: parseBlocks(initialBlocksJson),
    uploadFile,
  })

  // Hydrate from Markdown if no blocksJson was stored (e.g., legacy Notes / Vault Markdown)
  useEffect(() => {
    if (hydratedDocIdRef.current === docId) return
    hydratedDocIdRef.current = docId

    const blocks = parseBlocks(initialBlocksJson)
    if (blocks) {
      editor.replaceBlocks(editor.document, blocks)
      return
    }

    if (initialMarkdown.trim()) {
      const mdBlocks = editor.tryParseMarkdownToBlocks(initialMarkdown)
      if (mdBlocks.length > 0) {
        editor.replaceBlocks(editor.document, mdBlocks)
      }
    } else {
      editor.replaceBlocks(editor.document, [{ type: 'paragraph' }])
    }
  }, [docId, initialBlocksJson, initialMarkdown, editor])

  useEffect(() => {
    const unsubscribe = editor.onChange(() => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
      }
      timerRef.current = window.setTimeout(async () => {
        const blocksJson = JSON.stringify(editor.document)
        const markdown = await editor.blocksToMarkdownLossy(editor.document)
        onChange({ blocksJson, markdown })
      }, 350)
    })

    return () => {
      unsubscribe()
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
      }
    }
  }, [editor, onChange])

  return (
    <div className="notion-blocknote-wrapper -mx-4 sm:-mx-6">
      <BlockNoteView editor={editor} editable={editable} theme="light" />
    </div>
  )
}
