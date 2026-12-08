import { describe, expect, test } from 'bun:test'
import {
  buildD1MigrationSql,
  deriveProjectKey,
  mapLegacyTaskStatus,
  type LegacyDump,
} from './turso-to-d1'

describe('turso-to-d1 migration', () => {
  test('deriveProjectKey generates unique uppercase keys without collisions', () => {
    const used = new Set<string>(['INBOX'])
    expect(deriveProjectKey('Hasdev Platform', used)).toBe('HP')
    expect(deriveProjectKey('Hasdev Portal', used)).toBe('HP2')
    expect(deriveProjectKey('TimeNotes', used)).toBe('TIM')
    expect(deriveProjectKey('A', used)).toBe('AXX')
  })

  test('mapLegacyTaskStatus maps legacy statuses to Jira-style workflow', () => {
    expect(mapLegacyTaskStatus('pending')).toBe('backlog')
    expect(mapLegacyTaskStatus('in_progress')).toBe('in_progress')
    expect(mapLegacyTaskStatus('completed')).toBe('done')
    expect(mapLegacyTaskStatus('cancelled')).toBe('cancelled')
    expect(mapLegacyTaskStatus('unknown')).toBe('backlog')
  })

  test('buildD1MigrationSql unifies notes, books, markdown_docs, tasks, and preserves worklogs with private default', () => {
    const dump: LegacyDump = {
      users: [
        {
          id: 'u1',
          email: 'lutfi@example.com',
          name: 'Lutfi',
          password_hash: 'hash',
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
      ],
      projects: [
        {
          id: 'p1',
          user_id: 'u1',
          name: 'Hasdev Core',
          description: "Project's core",
          color: '#1e3a8a',
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
      ],
      notes: [
        {
          id: 'n1',
          user_id: 'u1',
          project_id: 'p1',
          title: 'API Keys',
          content: 'SECRET=123',
          created_at: '2026-01-02T00:00:00Z',
          updated_at: '2026-01-02T00:00:00Z',
        },
      ],
      books: [
        {
          id: 'b1',
          user_id: 'u1',
          title: 'Service Book',
          thumbnail: null,
          created_at: '2026-01-03T00:00:00Z',
          updated_at: '2026-01-03T00:00:00Z',
        },
      ],
      book_pages: [
        {
          id: 'bp1',
          book_id: 'b1',
          title: 'Chapter 1',
          content: '[{"type":"paragraph"}]',
          page_number: 1,
          created_at: '2026-01-03T01:00:00Z',
          updated_at: '2026-01-03T01:00:00Z',
        },
      ],
      markdown_docs: [
        {
          id: 'md1',
          user_id: 'u1',
          project_id: 'p1',
          title: 'Architecture ADR',
          content: '# ADR 001',
          source: 'manual',
          file_key: null,
          created_at: '2026-01-04T00:00:00Z',
          updated_at: '2026-01-04T00:00:00Z',
        },
      ],
      tasks: [
        {
          id: 't1',
          user_id: 'u1',
          title: 'Setup D1',
          description: 'Migrate schema',
          due_date: '2026-01-10',
          due_time: '09:00',
          priority: 'high',
          status: 'pending',
          project_id: 'p1',
          completed_at: null,
          reminder_minutes: 15,
          notified: 0,
          email_reminder_sent_at: null,
          email_due_sent_at: null,
          email_last_error: null,
          created_at: '2026-01-05T00:00:00Z',
          updated_at: '2026-01-05T00:00:00Z',
        },
        {
          id: 't2',
          user_id: 'u1',
          title: 'Inbox task',
          description: null,
          due_date: null,
          due_time: null,
          priority: 'medium',
          status: 'completed',
          project_id: null,
          completed_at: '2026-01-06T00:00:00Z',
          reminder_minutes: null,
          notified: 1,
          email_reminder_sent_at: null,
          email_due_sent_at: null,
          email_last_error: null,
          created_at: '2026-01-05T00:00:00Z',
          updated_at: '2026-01-06T00:00:00Z',
        },
      ],
      time_entries: [
        {
          id: 'te1',
          user_id: 'u1',
          project_id: 'p1',
          description: 'Working on D1',
          start_time: '2026-01-05T09:00:00Z',
          end_time: '2026-01-05T10:30:00Z',
          duration: 90,
          created_at: '2026-01-05T10:30:00Z',
          updated_at: '2026-01-05T10:30:00Z',
        },
      ],
      tags: [
        {
          id: 'tag1',
          user_id: 'u1',
          name: 'infra',
          color: '#1e3a8a',
          created_at: '2026-01-01T00:00:00Z',
        },
      ],
      time_entry_tags: [{ time_entry_id: 'te1', tag_name: 'infra', user_id: 'u1' }],
      note_tags: [{ note_id: 'n1', tag_name: 'infra', user_id: 'u1' }],
    }

    const { sql, stats } = buildD1MigrationSql(dump)

    expect(stats).toEqual({
      users: 1,
      projects: 1,
      documents: 4,
      issues: 2,
      timeEntries: 1,
      tags: 1,
      timeEntryTags: 1,
      documentTags: 1,
    })

    // Security invariant: never default migrated docs/projects to mcp_enabled
    expect(sql).not.toContain("'mcp_enabled'")
    expect(sql).toContain("'HC-1'")
    expect(sql).toContain("'INBOX-1'")
    expect(sql).toContain("'backlog'")
    expect(sql).toContain("'done'")
    expect(sql).toContain("'Project''s core'")
    expect(sql).toContain('INSERT OR IGNORE INTO document_tags')
  })
})
