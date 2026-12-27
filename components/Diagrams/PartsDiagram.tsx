import type { ReactNode } from 'react'

import { Box, Figure, Label, Wire, type Tone } from './svg'

/**
 * Parts in a row, and what goes between neighbours: which machine or program
 * talks to which one, and what it sends.
 */

interface Part {
  title: string
  /** A second, smaller line, up to 22 characters */
  note?: string
  /** A quiet line above the box, such as the queue it belongs to */
  over?: string
  tone?: Tone
  /** The title is an identifier: set it in the code face */
  code?: boolean
}

/** One arrow between two neighbours, with up to 20 characters beside it */
interface Line {
  text: string
  to: 'left' | 'right'
}

export default function PartsDiagram({
  parts,
  links,
  label,
  caption,
}: {
  /** Two or three parts, from left to right */
  parts: Part[]
  /** One entry for each gap between two parts, with one or two arrows in it */
  links: Line[][]
  label: string
  caption?: ReactNode
}) {
  const W = 156
  const GAP = 146
  const H = 72
  const y = parts.some((p) => p.over) ? 28 : 4
  const x0 = (760 - parts.length * W - (parts.length - 1) * GAP) / 2
  const x = (i: number) => x0 + i * (W + GAP)

  return (
    <Figure height={y + H + 8} label={label} caption={caption}>
      {links.map((lines, i) =>
        lines.map((line, k) => {
          const left = x(i) + W
          const right = left + GAP
          const lineY = y + H / 2 + (lines.length === 1 ? 0 : k === 0 ? -10 : 10)
          const [from, to] = line.to === 'right' ? [left, right] : [right, left]
          return (
            <g key={`${i}-${k}`}>
              <Wire from={[from, lineY]} to={[to, lineY]} tone="accent" />
              {/* The first text is above its arrow, the second one below */}
              <Label x={(left + right) / 2} y={k === 0 ? lineY - 9 : lineY + 18} text={line.text} />
            </g>
          )
        })
      )}
      {parts.map(({ over, ...part }, i) => (
        <g key={i}>
          {over && <Label x={x(i) + W / 2} y={14} text={over} tone="quiet" />}
          <Box {...part} x={x(i)} y={y} w={W} h={H} />
        </g>
      ))}
    </Figure>
  )
}
