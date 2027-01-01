import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { HeaderLinks } from './components/HeaderLinks'
import { ListsPage } from './components/ListsPage'
import { NetworkBackground } from './components/NetworkBackground'
import { OptionsForm } from './components/OptionsForm'
import { ResultList, StrengthTiles, type Result } from './components/ResultList'
import { SettingsPage } from './components/SettingsPage'
import { Sidebar, type Page } from './components/Sidebar'
import { fetchConfig, fetchRandomBytes, STATIC, type Config } from './lib/api'
import { generateBatch, type Remote } from './lib/batch'
import { entropy } from './lib/entropy'
import { textOf, type Part } from './lib/generate'
import {
  byLanguage,
  customLists,
  fetchIndex,
  fetchList,
  type CustomList,
  type ListInfo,
} from './lib/lists'
import { managerAddress } from './lib/managers'
import { problem, type Options } from './lib/options'
import { balanceLists, joinLanguages, type Pool } from './lib/pool'
import { Reserve } from './lib/rng'
import { loadApiKey, loadSettings, saveApiKey, saveSettings, type Settings } from './lib/settings'

const OFFLINE: Config = { version: '', randomOrg: false, passwordManagerUrl: '' }
const reason = (error: unknown) => (error instanceof Error ? error.message : String(error))

const PAGES: Page[] = ['passphrases', 'lists', 'settings']

function currentPage(): Page {
  const id = location.hash.slice(1) as Page
  return PAGES.includes(id) ? id : 'passphrases'
}

function usePage(): Page {
  const [page, setPage] = useState(currentPage)
  useEffect(() => {
    const onChange = () => {
      setPage(currentPage())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return page
}

export function App() {
  const page = usePage()
  const [settings, setSettings] = useState<Settings>(loadSettings)
  const [apiKey, setApiKey] = useState(loadApiKey)
  const [config, setConfig] = useState<Config>(OFFLINE)
  const [index, setIndex] = useState<ListInfo[] | null>(null)
  const [custom, setCustom] = useState<CustomList[] | null>(null)
  const [pool, setPool] = useState<Pool | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = useRef(0)

  const update = useCallback((change: Partial<Settings>) => {
    setSettings((old) => ({ ...old, ...change }))
  }, [])

  useEffect(() => saveSettings(settings), [settings])

  useEffect(() => {
    fetchConfig().then(setConfig, () => setConfig(OFFLINE))
    fetchIndex().then(setIndex, (e) => setError(reason(e)))
    customLists.all().then(setCustom, () => setCustom([]))
  }, [])

  // Ignore saved ids of lists that no longer exist.
  const known = useMemo(() => {
    if (!index || !custom) return null
    const ids = new Set([...index, ...custom].map((list) => list.id))
    return settings.lists.filter((id) => ids.has(id))
  }, [index, custom, settings.lists])

  const { balance } = settings
  useEffect(() => {
    if (!known || !custom || !index) return
    let current = true
    const load = (id: string) => custom.find((list) => list.id === id)?.words ?? fetchList(id)
    Promise.all(
      byLanguage(known, index).map((ids) => Promise.all(ids.map(load))),
    ).then(
      (languages) =>
        current && setPool(balance ? balanceLists(languages) : joinLanguages(languages)),
      (e) => current && setError(reason(e)),
    )
    return () => {
      current = false
    }
  }, [known, custom, index, balance])

  const { options } = settings
  const wantsRandomOrg = !STATIC && settings.source === 'random.org'
  const useRandomOrg = wantsRandomOrg && (config.randomOrg || apiKey !== '')
  const blocked = pool ? problem(options, pool.words.length) : null

  // Another key, or switching random.org off, drops the spare bytes.
  const remote = useMemo<Remote | undefined>(
    () =>
      useRandomOrg
        ? { reserve: new Reserve(), fetch: (count) => fetchRandomBytes(count, apiKey) }
        : undefined,
    [useRandomOrg, apiKey],
  )

  const regenerate = useCallback(async () => {
    if (!pool || problem(options, pool.words.length)) return
    const id = ++run.current
    setBusy(true)
    let note = ''
    let phrases: Part[][]
    try {
      phrases = await generateBatch(pool, options, remote)
    } catch (e) {
      note = `random.org was not used (${reason(e)}). This list uses only your browser's randomness.`
      phrases = await generateBatch(pool, options)
    }
    if (id !== run.current) return
    const list = phrases.map(textOf)
    setResult({ phrases, list, entropy: entropy(pool, options), options, pool, note, randomOrg: remote !== undefined })
    setBusy(false)
  }, [pool, options, remote])

  // Local randomness is free, so the list follows every change. random.org has
  // a daily quota: there the user presses Regenerate.
  useEffect(() => {
    if (!useRandomOrg) void Promise.resolve().then(regenerate)
  }, [regenerate, useRandomOrg])

  // Also stale when it was made before random.org was switched on.
  const stale =
    !result || result.options !== options || result.pool !== pool || result.randomOrg !== useRandomOrg

  const setOptions = (next: Options) => update({ options: next })
  const names = new Map([
    ...(index ?? []).map((list) => [list.id, `${list.language}, ${list.name}`] as const),
    ...(custom ?? []).map((list) => [list.id, list.name] as const),
  ])

  return (
    <div className="layout">
      <NetworkBackground />
      <Sidebar page={page} version={config.version} />
      <main className="content">
        <HeaderLinks />
        {error && (
          <p className="error" role="alert">
            Could not load: {error}. Reload the page to try again.
          </p>
        )}

        {page === 'passphrases' && (
          <>
            <div className="page-head">
              <div>
                <h1>Passphrases</h1>
                <p className="muted">You speak more than one language. Your passphrase should too.</p>
              </div>
            </div>
            {blocked && (
              <p className="error" role="alert">
                {blocked}
              </p>
            )}
            {wantsRandomOrg && !useRandomOrg && config !== OFFLINE && (
              <p className="notice" role="alert">
                random.org needs an API key. <a href="#settings">Add your key in Settings</a>. Until
                then this list uses only your browser's randomness.
              </p>
            )}
            {!blocked && useRandomOrg && stale && (
              <p className="notice">Press Regenerate to use random.org with these settings.</p>
            )}
            {result && !blocked && (
              <div className="stack">
                <StrengthTiles result={result} />
                <ResultList
                  result={result}
                  zxcvbn={settings.zxcvbn}
                  underline={settings.underline}
                  manager={managerAddress(settings.managerUrl, config.passwordManagerUrl)}
                />
              </div>
            )}
            <button
              type="button"
              className="primary regenerate"
              onClick={regenerate}
              disabled={busy || !pool || blocked !== null}
            >
              Regenerate
            </button>
            <h3>Options</h3>
            <OptionsForm options={options} onChange={setOptions} />
            <div className="section-head">
              <h3>Word lists</h3>
              <a href="#lists">Change</a>
            </div>
            <p className="tags">
              {(known ?? []).map((id) => (
                <span key={id} className="pill">
                  <bdi>{names.get(id)}</bdi>
                </span>
              ))}
              <span className="muted small">
                {(pool?.words.length ?? 0).toLocaleString('en')} different words
                {pool && pool.groups.length > 1 && ', equal share per language'}
              </span>
            </p>
          </>
        )}

        {page === 'lists' && index && custom && (
          <ListsPage
            index={index}
            custom={custom}
            selected={known ?? []}
            poolSize={pool?.words.length ?? 0}
            balance={balance}
            onBalance={(next) => update({ balance: next })}
            onSelect={(lists) => update({ lists })}
            onCustomChange={setCustom}
          />
        )}

        {page === 'settings' && (
          <SettingsPage
            settings={settings}
            serverKey={config.randomOrg}
            apiKey={apiKey}
            onApiKey={(key) => {
              saveApiKey(key)
              setApiKey(key)
            }}
            managerDefault={config.passwordManagerUrl}
            onChange={update}
          />
        )}
      </main>
    </div>
  )
}
