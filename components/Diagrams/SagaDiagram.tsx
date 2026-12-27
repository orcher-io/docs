import { Box, Figure, KeyArrow, Label, Wire, sides } from './svg'

/**
 * A saga: the steps go down on the left, each one level with the task that
 * undoes it on the right. The step that fails leads across, and from there the
 * way goes back up. A card under the picture says what each arrow means.
 */

interface SagaStep {
  title: string
  /** The task that undoes this step. Without one, the step comes after the failure and never runs. */
  undo?: string
  /** What goes wrong at this step, in a word or two. One step has it. */
  fails?: string
}

export default function SagaDiagram({
  start,
  steps,
  end,
  undone,
  label,
  explain,
}: {
  start: string
  steps: SagaStep[]
  /** Where the workflow ends if nothing fails */
  end: string
  /** Where it ends once everything is undone */
  undone: string
  label: string
  /** What the arrows mean, for the card under the picture */
  explain: { forward: string; fails: string; pair: string; back: string }
}) {
  const W = 280
  const H = 44
  const PITCH = 68
  const TOP = 30
  const RIGHT = 760 - W
  const y = (row: number) => TOP + row * PITCH
  const last = steps.findIndex((s) => s.fails)
  const step = (i: number) => ({ x: 0, y: y(i + 1), w: W, h: H })
  const undo = (i: number) => ({ x: RIGHT, y: y(i + 1), w: W, h: H })
  const first = { x: 60, y: y(0), w: W - 120, h: H }
  const finish = { x: 60, y: y(steps.length + 1), w: W - 120, h: H }
  const back = { x: RIGHT + 60, y: y(0), w: W - 120, h: H }

  return (
    <>
      <Figure height={y(steps.length + 1) + H + 8} label={label}>
        <Label x={W / 2} y={14} text="Steps" tone="quiet" />
        <Label x={RIGHT + W / 2} y={14} text="Compensations" tone="quiet" />
        <Box {...first} title={start} end />
        <Box {...back} title={undone} end />
        <Box {...finish} title={end} tone="quiet" />
        {steps.map((s, i) => {
          const failed = i === last
          const skipped = i > last
          return (
            <g key={i}>
              <Wire from={sides(i ? step(i - 1) : first).bottom} to={sides(step(i)).top} tone={skipped ? 'quiet' : 'accent'} />
              <Box {...step(i)} n={i + 1} title={s.title} mark={failed ? s.fails : skipped ? 'not run' : 'done'} tone={failed ? 'failed' : skipped ? 'quiet' : 'plain'} />
              {s.undo && (
                <>
                  <Wire from={sides(step(i)).right} to={sides(undo(i)).left} tone={failed ? 'failed' : 'pair'} />
                  <Box {...undo(i)} n={i + 1} title={s.undo} />
                  <Wire from={sides(undo(i)).top} to={sides(i ? undo(i - 1) : back).bottom} />
                </>
              )}
            </g>
          )
        })}
        <Wire from={sides(step(steps.length - 1)).bottom} to={sides(finish).top} tone="quiet" />
      </Figure>
      <div className="orx orxkey not-prose">
        <div>
          <p>Forward</p>
          <ul>
            <li>
              <KeyArrow way="down" tone="accent" />
              {explain.forward}
            </li>
            <li>
              <KeyArrow way="right" tone="pair" />
              {explain.pair}
            </li>
          </ul>
        </div>
        <div>
          <p>Back</p>
          <ul>
            <li>
              <KeyArrow way="right" tone="failed" />
              {explain.fails}
            </li>
            <li>
              <KeyArrow way="up" tone="plain" />
              {explain.back}
            </li>
          </ul>
        </div>
      </div>
    </>
  )
}
