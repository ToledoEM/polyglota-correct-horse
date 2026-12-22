import { ThemePicker } from './ThemePicker'

export type Page = 'passphrases' | 'lists' | 'settings'

const NAV: [Page, string, string][] = [
  ['passphrases', 'Passphrases', '✱'],
  ['lists', 'Word lists', '▤'],
  ['settings', 'Settings', '⚙'],
]

export function Sidebar({ page, version }: { page: Page; version: string }) {
  return (
    <aside className="sidebar">
      <div className="sidebar-head">
        <span className="brand">
          polyglota<span className="brand-accent">-horse</span>
        </span>
      </div>
      <nav aria-label="Main">
        {NAV.map(([id, name, glyph]) => (
          <a
            key={id}
            href={`#${id}`}
            className={page === id ? 'active' : ''}
            aria-current={page === id ? 'page' : undefined}
          >
            <span className="nav-icon" aria-hidden="true">
              {glyph}
            </span>
            {name}
          </a>
        ))}
      </nav>
      <ThemePicker compact />
      <p className="sidebar-credit">
        Made in this browser, never sent or stored. After{' '}
        <a href="https://xkcd.com/936/" target="_blank" rel="noopener noreferrer">
          XKCD 936
        </a>
        . {version}
      </p>
    </aside>
  )
}
