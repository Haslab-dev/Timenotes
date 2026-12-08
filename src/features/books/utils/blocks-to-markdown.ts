// Pure helper to extract readable Markdown from either plain Markdown or BlockNote JSON blocks.

interface BlockTextNode {
  type?: string
  text?: string
  href?: string
  content?: BlockTextNode[]
  styles?: { bold?: boolean; italic?: boolean; code?: boolean; strike?: boolean }
}

interface BlockNode {
  type?: string
  props?: Record<string, unknown>
  content?: BlockTextNode[] | string
  children?: BlockNode[]
}

function wrapInlineStyle(text: string, marker: string): string {
  const match = text.match(/^(\s*)([\s\S]*?)(\s*)$/)
  if (!match || !match[2]) return text
  return `${match[1]}${marker}${match[2]}${marker}${match[3]}`
}

function renderInline(nodes: BlockTextNode[] | string | undefined): string {
  if (!nodes) return ''
  if (typeof nodes === 'string') return nodes
  if (!Array.isArray(nodes)) return ''

  return nodes
    .map((n) => {
      if (n.type === 'link' && n.href) {
        const label = renderInline(n.content) || n.href
        return `[${label}](${n.href})`
      }
      let text = n.text ?? ''
      if (!text) return ''
      if (n.styles?.code) text = wrapInlineStyle(text, '`')
      if (n.styles?.bold) text = wrapInlineStyle(text, '**')
      if (n.styles?.italic) text = wrapInlineStyle(text, '*')
      if (n.styles?.strike) text = wrapInlineStyle(text, '~~')
      return text
    })
    .join('')
}

function renderBlock(block: BlockNode, depth = 0): string {
  const indent = '  '.repeat(depth)
  const text = renderInline(block.content)
  const lines: string[] = []

  switch (block.type) {
    case 'heading': {
      const level = Math.min(Math.max(Number(block.props?.level ?? 2), 1), 6)
      lines.push(`${'#'.repeat(level)} ${text}`)
      break
    }
    case 'bulletListItem':
      lines.push(`${indent}- ${text}`)
      break
    case 'numberedListItem':
      lines.push(`${indent}1. ${text}`)
      break
    case 'checkListItem': {
      const checked = Boolean(block.props?.checked)
      lines.push(`${indent}- [${checked ? 'x' : ' '}] ${text}`)
      break
    }
    case 'codeBlock': {
      const lang = String(block.props?.language ?? '')
      lines.push(`\`\`\`${lang}\n${text}\n\`\`\``)
      break
    }
    case 'quote':
      lines.push(`> ${text}`)
      break
    case 'image': {
      const url = String(block.props?.url ?? '')
      const caption = String(block.props?.caption ?? 'Image')
      if (url) lines.push(`![${caption}](${url})`)
      break
    }
    case 'dateTime': {
      const label = String(block.props?.label ?? 'Date & Time')
      const display = String(block.props?.display ?? '')
      if (display) lines.push(`> **${label}:** ${display}`)
      break
    }
    default:
      if (text.trim()) lines.push(`${indent}${text}`)
      break
  }

  if (Array.isArray(block.children) && block.children.length > 0) {
    for (const child of block.children) {
      const rendered = renderBlock(child, depth + 1)
      if (rendered) lines.push(rendered)
    }
  }

  return lines.join('\n')
}

export function extractReadableMarkdown(content: string, blocksJson?: string): string {
  const candidate = (blocksJson || content || '').trim()
  if (candidate.startsWith('[')) {
    try {
      const parsed = JSON.parse(candidate) as BlockNode[]
      if (Array.isArray(parsed)) {
        return parsed
          .map((b) => renderBlock(b))
          .filter(Boolean)
          .join('\n\n')
      }
    } catch {
      // fall through to raw content
    }
  }
  return content
}

export function estimateReadingMinutes(markdown: string): number {
  const words = markdown.trim().split(/\s+/).filter(Boolean).length
  return Math.max(1, Math.ceil(words / 200))
}
