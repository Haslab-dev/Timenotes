import { sha256Hex } from './auth'
import type { Env } from './types'

export interface SearchHit {
  entityType: 'document' | 'issue'
  id: string
  title: string
  snippet: string
  issueKey?: string
  docType?: string
  projectId?: string
  mcpVisibility: 'private' | 'mcp_enabled'
  score: number
  source: 'fts5' | 'vector' | 'hybrid'
}

export function sanitizeFtsQuery(raw: string): string {
  const tokens = raw
    .trim()
    .replace(/["'*(){}[\]:^]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 0)
  if (tokens.length === 0) return ''
  return tokens.map((t) => `"${t}"*`).join(' OR ')
}

export async function syncEntityVector(
  env: Env,
  input: {
    userId: string
    entityType: 'document' | 'issue'
    entityId: string
    title: string
    body: string
    projectId?: string | null
    mcpVisibility: 'private' | 'mcp_enabled'
  }
): Promise<void> {
  if (!env.AI || !env.VECTORIZE) return

  const text = `${input.title}\n\n${input.body}`.slice(0, 4000).trim()
  if (!text) return

  const contentHash = await sha256Hex(`${input.mcpVisibility}:${text}`)
  const existing = await env.DB.prepare(
    `SELECT content_hash FROM vector_sync_status WHERE entity_type = ? AND entity_id = ?`
  )
    .bind(input.entityType, input.entityId)
    .first<{ content_hash: string }>()

  if (existing?.content_hash === contentHash) {
    return
  }

  const aiResult = await env.AI.run('@cf/baai/bge-base-en-v1.5', { text: [text] })
  const vector = aiResult?.data?.[0]
  if (!vector || vector.length === 0) return

  const vectorId = `${input.entityType}:${input.entityId}`
  await env.VECTORIZE.upsert([
    {
      id: vectorId,
      values: vector,
      metadata: {
        user_id: input.userId,
        entity_type: input.entityType,
        entity_id: input.entityId,
        project_id: input.projectId ?? '',
        mcp_visibility: input.mcpVisibility,
      },
    },
  ])

  await env.DB.prepare(
    `INSERT INTO vector_sync_status (entity_type, entity_id, user_id, content_hash)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(entity_type, entity_id) DO UPDATE SET content_hash = excluded.content_hash, synced_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`
  )
    .bind(input.entityType, input.entityId, input.userId, contentHash)
    .run()
}

export async function deleteEntityVector(
  env: Env,
  entityType: 'document' | 'issue',
  entityId: string
): Promise<void> {
  if (env.VECTORIZE) {
    await env.VECTORIZE.deleteByIds([`${entityType}:${entityId}`]).catch(() => undefined)
  }
  await env.DB.prepare(`DELETE FROM vector_sync_status WHERE entity_type = ? AND entity_id = ?`)
    .bind(entityType, entityId)
    .run()
    .catch(() => undefined)
}

export async function hybridSearch(
  env: Env,
  options: {
    userId: string
    query: string
    projectId?: string
    docType?: string
    mcpOnly?: boolean
    limit?: number
  }
): Promise<SearchHit[]> {
  const limit = Math.min(Math.max(options.limit ?? 20, 1), 50)
  const ftsQuery = sanitizeFtsQuery(options.query)
  const hitsByKey = new Map<string, SearchHit>()

  if (ftsQuery) {
    const docVisFilter = options.mcpOnly ? `AND d.mcp_visibility = 'mcp_enabled'` : ''
    const docProjFilter = options.projectId ? `AND d.project_id = ?` : ''
    const docTypeFilter = options.docType ? `AND d.doc_type = ?` : ''

    const docParams: unknown[] = [ftsQuery, options.userId]
    if (options.projectId) docParams.push(options.projectId)
    if (options.docType) docParams.push(options.docType)
    docParams.push(limit)

    const docRows = await env.DB.prepare(
      `SELECT d.id, d.title, substr(d.content, 1, 200) AS snippet, d.doc_type, d.project_id, d.mcp_visibility
       FROM documents_fts f
       JOIN documents d ON d.id = f.id
       WHERE documents_fts MATCH ? AND d.user_id = ? AND d.is_archived = 0 ${docVisFilter} ${docProjFilter} ${docTypeFilter}
       ORDER BY rank
       LIMIT ?`
    )
      .bind(...docParams)
      .all<{
        id: string
        title: string
        snippet: string
        doc_type: string
        project_id: string | null
        mcp_visibility: 'private' | 'mcp_enabled'
      }>()

    docRows.results.forEach((row, idx) => {
      hitsByKey.set(`document:${row.id}`, {
        entityType: 'document',
        id: row.id,
        title: row.title,
        snippet: row.snippet || '',
        docType: row.doc_type,
        projectId: row.project_id ?? undefined,
        mcpVisibility: row.mcp_visibility,
        score: 1 / (idx + 1),
        source: 'fts5',
      })
    })

    if (!options.docType) {
      const issueVisFilter = options.mcpOnly ? `AND i.mcp_visibility = 'mcp_enabled'` : ''
      const issueProjFilter = options.projectId ? `AND i.project_id = ?` : ''
      const issueParams: unknown[] = [ftsQuery, options.userId]
      if (options.projectId) issueParams.push(options.projectId)
      issueParams.push(limit)

      const issueRows = await env.DB.prepare(
        `SELECT i.id, i.issue_key, i.title, substr(i.description, 1, 200) AS snippet, i.project_id, i.mcp_visibility
         FROM issues_fts f
         JOIN issues i ON i.id = f.id
         WHERE issues_fts MATCH ? AND i.user_id = ? ${issueVisFilter} ${issueProjFilter}
         ORDER BY rank
         LIMIT ?`
      )
        .bind(...issueParams)
        .all<{
          id: string
          issue_key: string
          title: string
          snippet: string
          project_id: string | null
          mcp_visibility: 'private' | 'mcp_enabled'
        }>()

      issueRows.results.forEach((row, idx) => {
        hitsByKey.set(`issue:${row.id}`, {
          entityType: 'issue',
          id: row.id,
          issueKey: row.issue_key,
          title: `${row.issue_key}: ${row.title}`,
          snippet: row.snippet || '',
          projectId: row.project_id ?? undefined,
          mcpVisibility: row.mcp_visibility,
          score: 1 / (idx + 1),
          source: 'fts5',
        })
      })
    }
  }

  // Optional Vectorize semantic search enrichment
  if (env.AI && env.VECTORIZE && options.query.trim().length >= 3) {
    try {
      const aiResult = await env.AI.run('@cf/baai/bge-base-en-v1.5', { text: [options.query] })
      const qVec = aiResult?.data?.[0]
      if (qVec && qVec.length > 0) {
        const filter: Record<string, unknown> = { user_id: options.userId }
        if (options.mcpOnly) filter.mcp_visibility = 'mcp_enabled'
        if (options.projectId) filter.project_id = options.projectId

        const vecRes = await env.VECTORIZE.query(qVec, { topK: limit, filter, returnMetadata: 'all' })
        for (const match of vecRes.matches) {
          const existing = hitsByKey.get(match.id)
          if (existing) {
            existing.score += match.score
            existing.source = 'hybrid'
            continue
          }
          const meta = match.metadata
          const entityType = meta?.entity_type === 'issue' ? 'issue' : 'document'
          const entityId = String(meta?.entity_id ?? match.id.split(':')[1] ?? '')
          if (!entityId) continue

          if (entityType === 'document') {
            const doc = await env.DB.prepare(
              `SELECT id, title, substr(content, 1, 200) AS snippet, doc_type, project_id, mcp_visibility
               FROM documents WHERE id = ? AND user_id = ? AND is_archived = 0`
            )
              .bind(entityId, options.userId)
              .first<{
                id: string
                title: string
                snippet: string
                doc_type: string
                project_id: string | null
                mcp_visibility: 'private' | 'mcp_enabled'
              }>()
            if (doc && (!options.mcpOnly || doc.mcp_visibility === 'mcp_enabled')) {
              hitsByKey.set(match.id, {
                entityType: 'document',
                id: doc.id,
                title: doc.title,
                snippet: doc.snippet || '',
                docType: doc.doc_type,
                projectId: doc.project_id ?? undefined,
                mcpVisibility: doc.mcp_visibility,
                score: match.score,
                source: 'vector',
              })
            }
          } else if (!options.docType) {
            const issue = await env.DB.prepare(
              `SELECT id, issue_key, title, substr(description, 1, 200) AS snippet, project_id, mcp_visibility
               FROM issues WHERE id = ? AND user_id = ?`
            )
              .bind(entityId, options.userId)
              .first<{
                id: string
                issue_key: string
                title: string
                snippet: string
                project_id: string | null
                mcp_visibility: 'private' | 'mcp_enabled'
              }>()
            if (issue && (!options.mcpOnly || issue.mcp_visibility === 'mcp_enabled')) {
              hitsByKey.set(match.id, {
                entityType: 'issue',
                id: issue.id,
                issueKey: issue.issue_key,
                title: `${issue.issue_key}: ${issue.title}`,
                snippet: issue.snippet || '',
                projectId: issue.project_id ?? undefined,
                mcpVisibility: issue.mcp_visibility,
                score: match.score,
                source: 'vector',
              })
            }
          }
        }
      }
    } catch {
      // Gracefully degrade to FTS5 when AI/Vectorize is unavailable
    }
  }

  return Array.from(hitsByKey.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
}
