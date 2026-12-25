<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="web/public/logo-dark.png">
    <img src="web/public/logo-light.png" alt="polyglota correct horse logo" width="180">
  </picture>
</p>


# polyglota correct horse

[![CI](https://github.com/ToledoEM/polyglota-correct-horse/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/ToledoEM/polyglota-correct-horse/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/ToledoEM/polyglota-correct-horse)](https://github.com/ToledoEM/polyglota-correct-horse/releases/latest)
[![License](https://img.shields.io/github/license/ToledoEM/polyglota-correct-horse)](https://github.com/ToledoEM/polyglota-correct-horse/blob/main/LICENSE)
[![Docs](https://img.shields.io/badge/docs-online-blue)](https://toledoem.github.io/polyglota-correct-horse/)
[![Home Assistant add-on](https://img.shields.io/badge/Home%20Assistant-add--on-18BCF2?logo=homeassistant&logoColor=white)](https://github.com/ToledoEM/polyglota-correct-horse/tree/main/polyglota_correct_horse#installation)
[![Version](https://img.shields.io/badge/dynamic/yaml?url=https%3A%2F%2Fraw.githubusercontent.com%2FToledoEM%2Fpolyglota-correct-horse%2Frelease%2Fpolyglota_correct_horse%2Fconfig.yaml&query=%24.version&label=Version&color=blue)](https://github.com/ToledoEM/polyglota-correct-horse/blob/release/polyglota_correct_horse/config.yaml)
[![Ingress](https://img.shields.io/badge/dynamic/yaml?url=https%3A%2F%2Fraw.githubusercontent.com%2FToledoEM%2Fpolyglota-correct-horse%2Frelease%2Fpolyglota_correct_horse%2Fconfig.yaml&query=%24.ingress&label=Ingress&color=brightgreen)](https://github.com/ToledoEM/polyglota-correct-horse/blob/release/polyglota_correct_horse/config.yaml)
[![Arch](https://img.shields.io/badge/dynamic/yaml?url=https%3A%2F%2Fraw.githubusercontent.com%2FToledoEM%2Fpolyglota-correct-horse%2Frelease%2Fpolyglota_correct_horse%2Fconfig.yaml&query=%24.arch&label=Arch&color=brightgreen)](https://github.com/ToledoEM/polyglota-correct-horse/pkgs/container/polyglota-correct-horse-addon)
[![AppArmor](https://img.shields.io/badge/AppArmor-yes-green)](https://github.com/ToledoEM/polyglota-correct-horse/blob/main/polyglota_correct_horse/apparmor.txt)
[![Open ports](https://img.shields.io/badge/open%20ports-none-green)](https://github.com/ToledoEM/polyglota-correct-horse/blob/main/polyglota_correct_horse/config.yaml)
[![CodeQL](https://github.com/ToledoEM/polyglota-correct-horse/actions/workflows/github-code-scanning/codeql/badge.svg)](https://github.com/ToledoEM/polyglota-correct-horse/actions/workflows/github-code-scanning/codeql)
[![Lint](https://img.shields.io/github/check-runs/ToledoEM/polyglota-correct-horse/main?nameFilter=Word%20lists%20%2B%20add-on&label=Lint)](https://github.com/ToledoEM/polyglota-correct-horse/actions/workflows/ci.yml)
[![Builder](https://img.shields.io/github/check-runs/ToledoEM/polyglota-correct-horse/main?nameFilter=Home%20Assistant%20app%20%28ubuntu-24.04%29&label=Builder)](https://github.com/ToledoEM/polyglota-correct-horse/actions/workflows/ci.yml)

**You speak more than one language. Your passphrase should too.**

A passphrase generator for Home Assistant, based on [XKCD 936](https://xkcd.com/936/) ("correct horse battery staple"), with word lists in 22 languages.

Your browser makes the passphrases. They are never sent to Home Assistant, logged or stored.

## Features

- Pick from 25 word lists, mix languages in one passphrase, or import your own `.txt` list.
- Choose the number of words, the separator, capitals and symbols, or use the math style.
- See the entropy of your settings and how long it would take to try all combinations.
- Copy the passphrases or download them as `.txt`, then open your password manager from the same page.
- Mix in numbers from random.org if you want a second source of randomness.
- Use one of seven themes, in light or dark.

## Installation

[![Add this repository to Home Assistant](https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg)](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2FToledoEM%2Fpolyglota-correct-horse%23release)

1. Use the button, or go to Settings > Apps > App store > ⋮ > Repositories and add `https://github.com/ToledoEM/polyglota-correct-horse#release`. Keep `#release` at the end: that branch only has published versions.
2. Install **polyglota correct horse** and start it.
3. Open it from the sidebar. It needs no open port, and you use your Home Assistant login.

It runs on `amd64` and `aarch64`.

## Configuration

It works without any configuration. Both options are optional, so Home Assistant hides them until you turn on "Show unused optional configuration options".

| Option | Purpose |
|---|---|
| `random_org_api_key` | A key from [api.random.org](https://api.random.org), shared by everyone who opens the app. Without it, the app asks each user for a key when they turn on random.org. |
| `password_manager_url` | Default address of the button that opens your password manager, for example your Vaultwarden. It must start with `http://` or `https://`. |

## More information

- The Documentation tab explains the options and the extra precautions for your most important passphrases. On GitHub, see [DOCS.md](https://github.com/ToledoEM/polyglota-correct-horse/blob/main/polyglota_correct_horse/DOCS.md).
- The [docs site](https://toledoem.github.io/polyglota-correct-horse/) covers entropy, randomness and custom word lists.
- Report problems in the [issues on GitHub](https://github.com/ToledoEM/polyglota-correct-horse/issues).

## Licence

[Apache-2.0](https://github.com/ToledoEM/polyglota-correct-horse/blob/main/LICENSE). The word lists and fonts keep their own licences, listed in [NOTICE](https://github.com/ToledoEM/polyglota-correct-horse/blob/main/NOTICE).
