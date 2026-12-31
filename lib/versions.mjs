// @ts-check
/**
 * The versions the guides are written for, each read from the one file that a
 * move to a new release has to change anyway:
 *
 *   engine  scripts/rest-endpoints.txt   (scripts/check-endpoints.mjs --update vX.Y.Z)
 *   SDKs    the manifest that samples/ is compiled against
 *
 * A guide names them with a token, in text and in code alike:
 *
 *   {{version:engine}}       0.8.1
 *   {{version:rust}}         0.22.0
 *   {{version:rust:minor}}   0.22
 *
 * Use a token for "the current version", such as an image tag or an install
 * line. Write the number itself where a sentence is about that one release
 * ("From SDK 0.22.0, ..."), because it must not change with the next one.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/** @type {Record<string, { file: string, pattern: RegExp }>} */
const SOURCES = {
  engine: { file: 'scripts/rest-endpoints.txt', pattern: /engine v(\d+\.\d+\.\d+)/ },
  rust: { file: 'samples/rust/Cargo.toml', pattern: /^orcher-sdk = "(\d+\.\d+\.\d+)"/m },
  typescript: {
    file: 'samples/typescript/package.json',
    pattern: /"@orcher\/sdk": "(\d+\.\d+\.\d+)"/,
  },
  python: { file: 'samples/python/requirements.txt', pattern: /^orcher-sdk==(\d+\.\d+\.\d+)/m },
  go: { file: 'samples/go/go.mod', pattern: /github\.com\/orcher-io\/sdk-go v(\d+\.\d+\.\d+)/ },
  java: {
    file: 'samples/java/pom.xml',
    pattern: /<orcher\.version>(\d+\.\d+\.\d+)<\/orcher\.version>/,
  },
}

const TOKEN = /\{\{version:([^{}]*)\}\}/g

/** @type {Record<string, string>} */
const cache = {}

/**
 * The version of `name` ("engine" or an SDK's language).
 *
 * @param {string} name
 */
export function version(name) {
  const source = SOURCES[name]
  if (!source) {
    throw new Error(`{{version:${name}}}: use one of ${Object.keys(SOURCES).join(', ')}`)
  }
  if (!cache[name]) {
    const found = readFileSync(join(process.cwd(), source.file), 'utf-8').match(source.pattern)
    if (!found) throw new Error(`${source.file}: no version of ${name} found`)
    cache[name] = found[1]
  }
  return cache[name]
}

/**
 * Replace every version token. Throws on an unknown one, which fails the build.
 *
 * @param {string} mdx
 */
export function expandVersions(mdx) {
  return mdx.replace(TOKEN, (token, inner) => {
    const [name, form, ...rest] = inner.split(':')
    const full = version(name)
    if (form === undefined) return full
    if (form === 'minor' && rest.length === 0) return full.split('.').slice(0, 2).join('.')
    throw new Error(`${token}: the only form is ":minor"`)
  })
}
