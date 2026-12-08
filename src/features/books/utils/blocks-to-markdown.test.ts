import { describe, expect, test } from 'bun:test'
import { estimateReadingMinutes, extractReadableMarkdown } from './blocks-to-markdown'

describe('E-Reader blocks-to-markdown converter', () => {
  test('converts BlockNote JSON blocks into readable Markdown', () => {
    const blocks = JSON.stringify([
      { type: 'heading', props: { level: 2 }, content: [{ type: 'text', text: 'Introduction' }] },
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Hello ' },
          { type: 'text', text: 'world', styles: { bold: true } },
        ],
      },
      {
        type: 'checkListItem',
        props: { checked: true },
        content: [{ type: 'text', text: 'Done' }],
      },
    ])

    const md = extractReadableMarkdown(blocks, blocks)
    expect(md).toContain('## Introduction')
    expect(md).toContain('Hello **world**')
    expect(md).toContain('- [x] Done')
  })

  test('moves leading/trailing whitespace outside bold/italic markers for valid CommonMark', () => {
    const blocks = JSON.stringify([
      {
        type: 'paragraph',
        content: [{ type: 'text', text: 'Bengkel Depok ', styles: { bold: true } }],
      },
    ])
    const md = extractReadableMarkdown(blocks, blocks)
    expect(md).toBe('**Bengkel Depok** ')
  })

  test('passes through plain Markdown and estimates reading time', () => {
    const md = extractReadableMarkdown('# Chapter 1\n\nSome plain markdown text.')
    expect(md).toBe('# Chapter 1\n\nSome plain markdown text.')
    expect(estimateReadingMinutes(md)).toBe(1)
  })
})
