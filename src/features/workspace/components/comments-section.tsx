import { useState } from 'react'
import { IconMessageCircle, IconRobot, IconSend, IconTrash } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  useAddComment,
  useComments,
  useDeleteComment,
} from '@/features/workspace/hooks/use-workspace'

interface CommentsSectionProps {
  entityType: 'issue' | 'document'
  entityId: string
  compact?: boolean
}

export function CommentsSection({ entityType, entityId, compact = false }: CommentsSectionProps) {
  const { data: comments = [], isLoading } = useComments(entityType, entityId)
  const addComment = useAddComment()
  const deleteComment = useDeleteComment()
  const [body, setBody] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!body.trim()) return
    await addComment.mutateAsync({ entityType, entityId, body: body.trim() })
    setBody('')
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
          <IconMessageCircle className="h-3.5 w-3.5" />
          Comments ({comments.length})
        </span>
      </div>

      <form onSubmit={handleSubmit} className="flex gap-1.5">
        <input
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Add a comment…"
          className="flex-1 h-8 rounded-md border border-border bg-background px-2.5 text-xs outline-none focus:ring-1 focus:ring-primary"
        />
        <Button type="submit" size="sm" className="h-8 px-2.5" disabled={addComment.isPending}>
          <IconSend className="h-3.5 w-3.5" />
        </Button>
      </form>

      {isLoading ? (
        <p className="text-xs text-muted-foreground">Loading comments…</p>
      ) : comments.length === 0 ? (
        <p className="text-xs text-muted-foreground">No comments yet.</p>
      ) : (
        <div className={compact ? 'space-y-2 max-h-60 overflow-y-auto' : 'space-y-2.5'}>
          {comments.map((c) => (
            <div
              key={c.id}
              className="group rounded-md border border-border bg-card/80 px-3 py-2 text-xs space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-medium text-foreground">
                  <span>{c.authorName}</span>
                  {c.authorType === 'mcp_agent' && (
                    <Badge variant="secondary" className="text-[10px] px-1 py-0 gap-0.5">
                      <IconRobot className="h-2.5 w-2.5" />
                      MCP
                    </Badge>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] text-muted-foreground">
                    {c.createdAt.toLocaleDateString()}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      deleteComment.mutate({ id: c.id, entityType, entityId })
                    }
                    className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive"
                    title="Delete comment"
                  >
                    <IconTrash className="h-3 w-3" />
                  </button>
                </div>
              </div>
              <p className="text-foreground/90 whitespace-pre-wrap leading-relaxed">{c.body}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
