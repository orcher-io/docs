// @ts-check
/**
 * For a static export (NEXT_OUTPUT=export): write a page at the old address of
 * each guide that moved (lib/moved-pages.mjs), which leads to the new one. A
 * static host such as GitHub Pages can't redirect. Runs after `next build`.
 * scripts/check-links.mjs checks that the new addresses exist.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { movedPages } from '../lib/moved-pages.mjs'

if (process.env.NEXT_OUTPUT !== 'export') process.exit(0)

const OUT = join(process.cwd(), 'out')
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '/docs'
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://orcher.io'

/** @param {string} to */
const page = (to) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>This page has moved</title>
<link rel="canonical" href="${siteUrl}${to}">
<script>location.replace(${JSON.stringify(to)} + location.search + location.hash)</script>
<meta http-equiv="refresh" content="0; url=${to}">
</head>
<body><p>This page has moved to <a href="${to}">${to}</a>.</p></body>
</html>
`

const moved = movedPages()
for (const [from, to] of moved) {
  const [path, anchor] = to.split('#')
  mkdirSync(join(OUT, from), { recursive: true })
  // `wx`: never write over a real page
  writeFileSync(
    join(OUT, from, 'index.html'),
    page(`${basePath}${path}/${anchor ? `#${anchor}` : ''}`),
    { flag: 'wx' }
  )
}
console.log(`write-redirects: ${moved.length} old addresses lead to their new page`)
