import { httpUrl } from './settings'

export const MANAGERS: [string, string][] = [
  ['Bitwarden', 'https://vault.bitwarden.com/'],
  ['Bitwarden EU', 'https://vault.bitwarden.eu/'],
  ['1Password', 'https://my.1password.com/'],
  ['Proton Pass', 'https://pass.proton.me/'],
]

/** The saved address, else the server's default, else Bitwarden. */
export const managerAddress = (saved: string | null, fallback: string) =>
  saved ?? httpUrl(fallback) ?? MANAGERS[0][1]

export const managerName = (address: string) =>
  MANAGERS.find(([, url]) => url === address)?.[0] ?? 'password manager'
