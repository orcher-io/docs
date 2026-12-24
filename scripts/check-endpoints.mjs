#!/usr/bin/env node
// @ts-check
/**
 * REST endpoint checker.
 *
 * Compares the REST endpoints the guides mention with the ones the engine
 * serves, listed in scripts/rest-endpoints.txt. Fails (exit 1) when:
 *
 * - a guide calls an endpoint the engine does not serve, or with a method it
 *   does not accept: a `curl` command, or `GET /executions` in the text of /guides/api;
 * - a guide names a path under /api/v1 that no endpoint has or starts with;
 * - the engine serves an endpoint that no page under /guides/api mentions.
 *
 * Usage:
 *   node scripts/check-endpoints.mjs
 *   node scripts/check-endpoints.mjs --update v0.7.16   # list another engine's
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'

import { ROOT, guidePages } from './lib/guides.mjs'

const LIST = join(ROOT, 'scripts', 'rest-endpoints.txt')
const ROUTES = 'crates/server/src/api/rest/v1/routes.rs'
const METHODS = 'GET|POST|PUT|PATCH|DELETE'

/** Endpoints the guides leave out on purpose. */
const UNDOCUMENTED = [
  // Every registry call answers 501: the engine has no registry behind it.
  /^\/registry\//,
  // These describe API versions that do not exist. `v1` is the only one.
  /^\/version$/,
  /^\/version\/(compatibility|migration)\//,
]

const flag = process.argv.indexOf('--update')
if (flag !== -1) {
  await update(process.argv[flag + 1])
  process.exit(0)
}

/** @typedef {{ method: string, path: string, pattern: RegExp }} Endpoint */

/** @type {Endpoint[]} */
const endpoints = readFileSync(LIST, 'utf8')
  .split('\n')
  .filter((line) => line && !line.startsWith('#'))
  .map((line) => {
    const [method, path] = line.split(' ')
    return { method, path, pattern: new RegExp(`^${path.replace(/:\w+/g, '[^/]+')}$`) }
  })

/** @type {string[]} */
const problems = []
/** @type {Set<Endpoint>} */
const documented = new Set()

for (const [route, file] of guidePages()) {
  const inApiGuide = route === '/guides/api' || route.startsWith('/guides/api/')
  // Joins `\`-continued shell lines, keeping the line count.
  const lines = readFileSync(file, 'utf8').split('\n')
  for (let i = 0; i < lines.length; i++) {
    const start = i
    let line = lines[i]
    while (line.endsWith('\\') && i + 1 < lines.length) line = `${line.slice(0, -1)} ${lines[++i]}`
    for (const { method, path } of mentions(line, inApiGuide)) {
      const matches = endpoints.filter(
        (e) => e.pattern.test(path) && (method === undefined || e.method === method)
      )
      if (inApiGuide) for (const e of matches) documented.add(e)
      const isPrefix = method === undefined && endpoints.some((e) => e.path.startsWith(`${path}/`))
      if (matches.length === 0 && !isPrefix) {
        const call = [method, `/api/v1${path}`].filter(Boolean).join(' ')
        problems.push(`${relative(ROOT, file)}:${start + 1}: the engine does not serve ${call}`)
      }
    }
  }
}

for (const e of endpoints) {
  if (documented.has(e) || UNDOCUMENTED.some((skip) => skip.test(e.path))) continue
  problems.push(`no page under /guides/api mentions ${e.method} ${e.path}`)
}

for (const problem of problems) console.error(problem)
console.log(`${endpoints.length} endpoints checked, ${problems.length} problems`)
process.exit(problems.length === 0 ? 0 : 1)

/**
 * The endpoints one line mentions. `method` is missing where the line only
 * names a path.
 * @param {string} line
 * @param {boolean} inApiGuide
 * @returns {{ method: string | undefined, path: string }[]}
 */
function mentions(line, inApiGuide) {
  /** @type {{ method: string | undefined, path: string }[]} */
  const found = []
  const isCurl = /(^|[\s(`])curl\s/.test(line)
  const curlMethod =
    line.match(new RegExp(`(?:-X|--request)\\s*(${METHODS})\\b`))?.[1] ??
    (/\s(-d|--data\S*)\s/.test(line) ? 'POST' : 'GET')
  for (const m of line.matchAll(new RegExp(`(?:\\b(${METHODS}) )?\\S*?/api/v1(/[^\\s"'\`?#|)]+)`, 'g'))) {
    found.push({ method: m[1] ?? (isCurl ? curlMethod : undefined), path: clean(m[2]) })
  }
  // `GET /executions`, relative to /api/v1. Elsewhere it can be a reader's own API.
  if (!inApiGuide) return found
  for (const m of line.matchAll(new RegExp(`\`(${METHODS}) (/(?!api/v1)[^\\s\`?]+)[^\`]*\``, 'g'))) {
    found.push({ method: m[1], path: clean(m[2]) })
  }
  return found
}

/** @param {string} path */
function clean(path) {
  return path.replace(/[.,;:/]+$/, '')
}

/**
 * Writes the endpoints that an engine release serves to the list.
 * @param {string | undefined} tag
 */
async function update(tag) {
  if (!tag) throw new Error('--update needs an engine tag, such as v0.7.16')
  const url = `https://raw.githubusercontent.com/orcher-io/orcher/${tag}/${ROUTES}`
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url}: ${response.status}`)
  const source = (await response.text()).replace(/^\s*\/\/.*$/gm, '')
  /** @type {Set<string>} */
  const found = new Set()
  for (const m of source.matchAll(/\.route\(\s*"([^"]+)",([\s\S]*?)(?=\.route\(|\n}|\n\s*\.(?:merge|layer|nest))/g)) {
    for (const method of m[2].matchAll(/\b(get|post|put|patch|delete)\(/g)) {
      found.add(`${method[1].toUpperCase()} ${m[1]}`)
    }
  }
  if (found.size === 0) throw new Error(`${url}: no routes found`)
  const header = [
    `# REST endpoints of engine ${tag}, relative to /api/v1.`,
    `# Written by: node scripts/check-endpoints.mjs --update ${tag}`,
  ]
  const byPath = (/** @type {string} */ a, /** @type {string} */ b) =>
    a.split(' ')[1].localeCompare(b.split(' ')[1]) || a.localeCompare(b)
  writeFileSync(LIST, [...header, ...[...found].sort(byPath), ''].join('\n'))
  console.log(`${found.size} endpoints written to ${relative(ROOT, LIST)}`)
}
