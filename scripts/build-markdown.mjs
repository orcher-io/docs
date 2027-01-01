#!/usr/bin/env node
// @ts-check
/**
 * Write every guide as plain Markdown, for people and coding agents that read
 * the docs without a browser: `/guides/core/tasks` is also served as
 * `/guides/core/tasks.md`, with its code samples in the page, and `/llms.txt`
 * lists all pages (https://llmstxt.org).
 *
 * Runs before `next dev` and `next build` (see package.json) and writes to
 * public/, so the copies come from the same sources as the pages and can't get
 * out of step with them. The output is git-ignored.
 *
 * Only JSX is rewritten; all other Markdown is copied as it stands. A
 * component that toMarkdown() doesn't know fails the build: add it there.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import matter from 'gray-matter'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import remarkMdx from 'remark-mdx'
import remarkParse from 'remark-parse'
import { unified } from 'unified'

import { ROOT, guidePages } from './lib/guides.mjs'
import { expandCodeSamples } from '../lib/samples.mjs'

const PUBLIC = join(ROOT, 'public')
const SITE =
  (process.env.NEXT_PUBLIC_SITE_URL || 'https://orcher.io').replace(/\/+$/, '') +
  (process.env.NEXT_PUBLIC_BASE_PATH ?? '/docs')

/** Diagrams that take no `label` of their own. @type {Record<string, string>} */
const DIAGRAMS = {
  SystemDiagram:
    'Your application, the CLI and the dashboard call the engine. Workers call in to the engine on a long poll. The engine keeps all state in PostgreSQL. All of it runs in your infrastructure.',
  RunCrashDiagram:
    'A worker runs a workflow, and each result is saved in the journal. The worker is killed in the middle of a task. A new worker calls the function again, reads the saved results instead of running those tasks, and runs the interrupted task and the rest.',
  ReplayTimeline:
    'The first run crashes part of the way. The replay reads the finished steps from the journal, and runs only the others.',
}

/** Elements that only lay out what is in them. */
const LAYOUT = new Set(['div', 'span', 'section', 'Tabs', 'p'])
const INLINE = new Set(['span', 'a', 'code', 'kbd', 'strong', 'em', 'b', 'i'])

const parser = unified().use(remarkParse).use(remarkMdx).use(remarkGfm).use(remarkMath)

/** @param {string} url a link in a guide -> the Markdown copy it leads to */
function absolute(url) {
  if (!url.startsWith('/') || url.startsWith('//')) return url
  const [path, anchor] = url.split('#')
  const page = path.replace(/\/$/, '')
  const target = page === '/guides' || page.startsWith('/guides/') ? `${page}.md` : page
  return `${SITE}${target}${anchor ? `#${anchor}` : ''}`
}

/** @param {any} node @param {string} name @returns {string | undefined} */
function attribute(node, name) {
  const value = node.attributes?.find((/** @type {any} */ a) => a.name === name)?.value
  return typeof value === 'string' ? value : undefined
}

/**
 * A list of linked cards, `{[{ href: '…', title: '…', body: '…' }].map(…)}`,
 * as a Markdown list.
 *
 * @param {any} node an MDX expression
 */
function cards(node) {
  const call = node.data?.estree?.body[0]?.expression
  const elements = call?.callee?.property?.name === 'map' && call.callee.object.elements
  if (!elements) return undefined
  const items = elements.map((/** @type {any} */ e) =>
    Object.fromEntries(
      (e.properties ?? []).map((/** @type {any} */ p) => [p.key.name, p.value.value])
    )
  )
  if (!items.every((/** @type {any} */ i) => i.href && i.title && i.body)) return undefined
  return items
    .map((/** @type {any} */ i) => `- [${i.title}](${absolute(i.href)}): ${i.body}`)
    .join('\n')
}

/**
 * @param {string} source MDX without frontmatter, code samples expanded
 * @param {string} where for error messages
 */
export function toMarkdown(source, where) {
  /** @param {any} node @returns {string} */
  function render(node) {
    switch (node.type) {
      case 'mdxJsxFlowElement':
      case 'mdxJsxTextElement':
        return element(node)
      case 'mdxjsEsm':
        return ''
      case 'mdxFlowExpression':
      case 'mdxTextExpression':
        if (/^\s*\/\*[\s\S]*\*\/\s*$/.test(node.value)) return ''
        if (/^\s*(['"])[^'"\\]*\1\s*$/.test(node.value)) return node.value.trim().slice(1, -1)
        const list = cards(node)
        if (list) return list
        throw new Error(`${where}: can't write {${node.value}} as Markdown`)
      case 'paragraph':
        // Block elements on lines of their own, which MDX reads as one paragraph
        if (node.children.some((/** @type {any} */ c) => c.name && !INLINE.has(c.name))) return blocks(node)
        break
      case 'link':
        if (node.url.startsWith('/')) {
          return `[${node.children.map(render).join('')}](${absolute(node.url)})`
        }
    }
    const start = node.position.start.offset
    let text = ''
    let at = start
    for (const child of node.children ?? []) {
      text += source.slice(at, child.position.start.offset) + render(child)
      at = child.position.end.offset
    }
    text += source.slice(at, node.position.end.offset)
    if (node.type === 'heading') text = text.replace(/\s*\[#[^\]]+\]\s*$/, '')
    if (node.type === 'text') text = text.replace(/&apos;/g, "'")
    return text
  }

  /** The blocks of a node, without the indentation they have inside JSX. @param {any} node */
  function blocks(node) {
    /** @type {string[]} */
    const out = []
    let previousInline = false
    for (const child of node.children) {
      const inline =
        child.type === 'text' || (child.type === 'mdxJsxTextElement' && INLINE.has(child.name))
      // What element() returns has lost its indentation already
      const indent = child.type.startsWith('mdxJsx') ? '' : ' '.repeat(child.position.start.column - 1)
      const text = render(child)
        .split('\n')
        .map((line, i) => (i && indent && line.startsWith(indent) ? line.slice(indent.length) : line))
        .join('\n')
      if (inline && previousInline) out[out.length - 1] += text
      else if (text.trim()) out.push(text)
      previousInline = inline
    }
    return out.map((text) => text.replace(/^\n+|\s+$/g, '')).join('\n\n')
  }

  /** On one line, for the text of a link or heading. @param {any} node */
  const line = (node) => blocks(node).replace(/\s+/g, ' ').trim()

  /** @param {any} node @returns {string} */
  function element(node) {
    const { name } = node
    if (!name || LAYOUT.has(name)) return blocks(node)
    if (/^h[1-6]$/.test(name)) return `${'#'.repeat(Number(name[1]))} ${line(node)}`
    if (name.startsWith('Icon')) return ''
    if (name === 'code' || name === 'kbd') return `\`${line(node)}\``
    if (name === 'strong' || name === 'b') return `**${line(node)}**`
    if (name === 'em' || name === 'i') return `*${line(node)}*`
    if (name === 'br') return '\n'
    if (name === 'TabPanel') return `**${attribute(node, 'label')}**\n\n${blocks(node)}`
    if (name === 'Admonition') {
      const type = attribute(node, 'type') ?? 'note'
      const title = attribute(node, 'title')
      const heading = `**${type[0].toUpperCase()}${type.slice(1)}${title ? `: ${title}` : ''}**`
      return `${heading}\n\n${blocks(node)}`
        .split('\n')
        .map((l) => (l ? `> ${l}` : '>'))
        .join('\n')
    }
    if (name === 'a' || name === 'Link') {
      const href = absolute(attribute(node, 'href') ?? '')
      // A card: a heading, and a line about the page
      const [title, ...rest] = blocks(node).split(/\n{2,}/)
      const label = title.replace(/^#+\s*/, '').replace(/\s+/g, ' ')
      const about = rest.join(' ').replace(/\s+/g, ' ').trim()
      return about ? `- [${label}](${href}): ${about}` : `[${label}](${href})`
    }
    const label = attribute(node, 'label') ?? DIAGRAMS[name]
    if (label && !node.children.length) {
      const caption = attribute(node, 'caption')
      return `*Diagram: ${label.replace(/\.?$/, '.')}${caption ? ` ${caption}` : ''}*`
    }
    throw new Error(
      `${where}: scripts/build-markdown.mjs doesn't know how to write <${name}> as Markdown`
    )
  }

  // What was dropped leaves blank lines behind. Those in code stay as they are.
  return render(parser.parse(source))
    .split(/^((?:> )?`{3,})(?!`)([^\n]*\n[\s\S]*?\n\1)$/m)
    .map((part, i) => (i % 3 === 0 ? part.replace(/\n{3,}/g, '\n\n') : part))
    .join('')
    .trim()
}

/** The order of /llms.txt; a section that isn't named here comes last. */
const SECTIONS = [
  'getting-started',
  'core',
  'sdk',
  'patterns',
  'use-cases',
  'learning',
  'local-development',
  'api',
  'deployment',
  'operations',
  'observability',
  'security',
  'resources',
]

/** @type {Map<string, string[]>} */
const sections = new Map(SECTIONS.map((name) => [name, []]))
const outputs = new Map()
for (const [route, file] of [...guidePages()].sort(([a], [b]) => a.localeCompare(b))) {
  const { data, content } = matter(readFileSync(file, 'utf-8'))
  const where = file.slice(ROOT.length + 1)
  const about = data.description ?? data.subtitle
  outputs.set(
    `${route}.md`,
    `# ${data.title}\n\n${about ? `${about}\n\n` : ''}Web page: ${SITE}${route}\n\n${toMarkdown(expandCodeSamples(content), where)}\n`
  )
  const section = route.split('/')[2]
  if (!section) continue
  if (!sections.has(section)) sections.set(section, [])
  sections.get(section)?.push(`- [${data.title}](${SITE}${route}.md)${about ? `: ${about}` : ''}`)
}

/** @param {string} name */
const heading = (name) =>
  ({ sdk: 'SDKs and CLI', api: 'API' })[name] ??
  name.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())

const index = `# Orcher

> Orcher runs workflows that survive crashes and restarts. You write a workflow as ordinary code in Rust, TypeScript, Python, Go or Java, and the engine saves every step in PostgreSQL.

Every page of the docs is here as plain Markdown, with its code samples. For the address of a page's Markdown, add \`.md\` to the address of the page. Pages about all languages show the same code once for each. The versions that the docs are written for are in [Guarantees](${SITE}/guides/core/guarantees.md).

${[...sections]
  .filter(([, pages]) => pages.length)
  .map(([name, pages]) => `## ${heading(name)}\n\n${pages.join('\n')}`)
  .join('\n\n')}
`
outputs.set('/llms.txt', index)

// Copies of pages that are gone must not stay
rmSync(join(PUBLIC, 'guides'), { recursive: true, force: true })
rmSync(join(PUBLIC, 'guides.md'), { force: true })
for (const [path, text] of outputs) {
  mkdirSync(dirname(join(PUBLIC, path)), { recursive: true })
  writeFileSync(join(PUBLIC, path), text)
}
console.log(`markdown: ${outputs.size - 1} pages and llms.txt -> public/`)
