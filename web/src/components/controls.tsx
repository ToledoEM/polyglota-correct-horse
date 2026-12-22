import type { ReactNode } from 'react'

export function Segmented<T extends string>(props: {
  label: string
  value: T
  items: readonly (readonly [T, string])[]
  onPick: (value: T) => void
}) {
  return (
    <div className="segmented" role="group" aria-label={props.label}>
      {props.items.map(([value, name]) => (
        <button
          key={value}
          type="button"
          className={value === props.value ? 'active' : ''}
          aria-pressed={value === props.value}
          onClick={() => props.onPick(value)}
        >
          {name}
        </button>
      ))}
    </div>
  )
}

export function Stepper(props: {
  label: string
  value: number
  limits: readonly [number, number]
  onPick: (value: number) => void
}) {
  const [low, high] = props.limits
  return (
    <Field label={props.label}>
      <div className="stepper" role="group" aria-label={props.label}>
        <button
          type="button"
          aria-label={`Fewer ${props.label.toLowerCase()}`}
          disabled={props.value <= low}
          onClick={() => props.onPick(props.value - 1)}
        >
          −
        </button>
        <output>{props.value}</output>
        <button
          type="button"
          aria-label={`More ${props.label.toLowerCase()}`}
          disabled={props.value >= high}
          onClick={() => props.onPick(props.value + 1)}
        >
          +
        </button>
      </div>
    </Field>
  )
}

export function Field(props: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="field">
      <span>{props.label}</span>
      {props.children}
      {props.hint && <span className="muted small">{props.hint}</span>}
    </div>
  )
}
