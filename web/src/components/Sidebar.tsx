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
        <img className="logo logo-light" src="logo-light.png" alt="" width="256" height="256" />
        <img className="logo logo-dark" src="logo-dark.png" alt="" width="256" height="256" />
        <span className="brand">
          polyglota-<span className="brand-accent">correct-horse</span>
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
      <p className="sidebar-credit">
        Made in this browser, never sent or stored. After{' '}
        <a href="https://xkcd.com/936/" target="_blank" rel="noopener noreferrer">
          XKCD 936
        </a>
        .
      </p>
      <p className="sidebar-credit sidebar-version">
        {version && <>v{version}<br /></>}
        made by ToledoEM
      </p>
    </aside>
  )
}
