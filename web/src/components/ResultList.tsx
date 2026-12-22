import { useEffect, useState, type ClipboardEvent, type CSSProperties } from 'react'
import { copyText, downloadText } from '../lib/clipboard'
import type { Entropy } from '../lib/entropy'
import type { Part } from '../lib/generate'
import { managerName } from '../lib/managers'
import type { Options } from '../lib/options'
import type { Pool } from '../lib/pool'
import { httpUrl } from '../lib/settings'
import { ATTACKS, crackSeconds, duration, loadChecker, rating } from '../lib/strength'

export interface Result {
  phrases: Part[][]
  /** The same passphrases as plain text: what is copied, downloaded and checked. */
  list: string[]
  entropy: Entropy
  options: Options
  pool: Pool
  note: string
  /** random.org was asked for; `note` says so if it failed. */
  randomOrg: boolean
}

function Tile(props: { value: string; label: string; hint: string }) {
  return (
    <div className="tile">
      <div className="tile-value">{props.value}</div>
      <div className="tile-label">{props.label}</div>
      <div className="tile-hint">{props.hint}</div>
    </div>
  )
}

export function StrengthTiles({ result }: { result: Result }) {
  const { entropy, options } = result
  const worstCase = result.pool.groups.length > 1 ? ', worst case' : ''
  return (
    <>
      <div className="tiles">
        <Tile
          value={`${entropy.upperBound ? '≤ ' : ''}${Math.floor(entropy.total)} bits`}
          label="Entropy"
          hint={`${options.words} words × ${entropy.perWord.toFixed(1)}${entropy.extra >= 0.05 ? ` + ${entropy.extra.toFixed(1)}` : ''}${worstCase}`}
        />
        <Tile value={rating(entropy.total).label} label="Strength" hint="from entropy" />
        {ATTACKS.map(({ label, hint, rate }) => (
          <Tile key={label} value={duration(crackSeconds(entropy.total, rate))} label={label} hint={hint} />
        ))}
      </div>
      {entropy.upperBound && (
        <p className="muted small">
          Without a clear separator, different words can form the same text, so the real entropy may
          be lower.
        </p>
      )}
    </>
  )
}

/** Words in the text colour, everything between them in the accent colour, and optional underlines. */
export function Phrase({ parts, underline }: { parts: Part[]; underline: boolean }) {
  return (
    <code dir="auto">
      {parts.map(({ text, language }, i) =>
        language === undefined ? (
          <b key={i}>{text}</b>
        ) : (
          <span
            key={i}
            className={underline ? 'language' : undefined}
            style={underline ? ({ '--language': language } as CSSProperties) : undefined}
          >
            {text}
          </span>
        ),
      )}
    </code>
  )
}

/** Text selected by hand is copied without its colours and underlines. */
function copyPlain(event: ClipboardEvent) {
  event.clipboardData.setData('text/plain', String(window.getSelection()))
  event.preventDefault()
}

function useScores(list: string[], enabled: boolean) {
  const [state, setState] = useState<{ list: string[]; scores: string[] }>({ list, scores: [] })
  useEffect(() => {
    if (!enabled) return
    let current = true
    const work = async () => {
      const scores: string[] = []
      try {
        const check = await loadChecker()
        for (const text of list) {
          // Let the page paint between two checks.
          await new Promise((resolve) => setTimeout(resolve))
          if (!current) return
          const { score, bits } = check(text)
          scores.push(`zxcvbn ${score}/4, ~${Math.round(bits)} bits`)
          setState({ list, scores: [...scores] })
        }
      } catch {
        if (current) setState({ list, scores: list.map(() => 'zxcvbn could not be loaded') })
      }
    }
    void work()
    return () => {
      current = false
    }
  }, [list, enabled])
  return enabled && state.list === list ? state.scores : []
}

export function ResultList(props: {
  result: Result
  zxcvbn: boolean
  underline: boolean
  manager: string
}) {
  const { list, phrases, note } = props.result
  const [message, setMessage] = useState<{ list: string[]; row: number; ok: boolean } | null>(null)
  const scores = useScores(list, props.zxcvbn)
  const shown = message?.list === list ? message : null
  const manager = httpUrl(props.manager)

  const copy = async (text: string, row: number) => {
    setMessage({ list, row, ok: await copyText(text) })
  }
  const label = (row: number, idle: string) =>
    shown?.row === row ? (shown.ok ? 'Copied' : 'Copy failed') : idle

  return (
    <div className="card">
      {note && (
        <p className="error" role="status">
          {note}
        </p>
      )}
      <ol className="phrases" onCopy={copyPlain}>
        {list.map((text, i) => (
          <li key={i}>
            <div>
              <Phrase parts={phrases[i]} underline={props.underline} />
              {scores[i] && <span className="pill">{scores[i]}</span>}
            </div>
            <button type="button" onClick={() => copy(text, i)} aria-label={`Copy passphrase ${i + 1}`}>
              {label(i, 'Copy')}
            </button>
          </li>
        ))}
      </ol>
      <p className="visually-hidden" role="status">
        {shown && (shown.ok ? 'Copied to the clipboard' : 'Copy failed, select the text instead')}
      </p>
      <div className="actions">
        <button type="button" onClick={() => copy(list.join('\n'), -1)}>
          {label(-1, 'Copy all')}
        </button>
        <button type="button" onClick={() => downloadText(`${list.join('\n')}\n`, 'passphrases.txt')}>
          Download .txt
        </button>
        {manager && (
          <a className="button" href={manager} target="_blank" rel="noopener noreferrer">
            Open {managerName(manager)}
          </a>
        )}
      </div>
    </div>
  )
}
