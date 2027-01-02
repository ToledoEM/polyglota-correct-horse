<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="web/public/logo-dark.png">
    <img src="web/public/logo-light.png" alt="polyglota correct horse logo" width="180">
  </picture>
</p>

# polyglota correct horse

[![CI](https://github.com/ToledoEM/polyglota-correct-horse/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/ToledoEM/polyglota-correct-horse/actions/workflows/ci.yml)
[![Coverage](https://codecov.io/gh/ToledoEM/polyglota-correct-horse/graph/badge.svg)](https://codecov.io/gh/ToledoEM/polyglota-correct-horse)
[![Release](https://img.shields.io/github/v/release/ToledoEM/polyglota-correct-horse)](https://github.com/ToledoEM/polyglota-correct-horse/releases/latest)
[![License](https://img.shields.io/github/license/ToledoEM/polyglota-correct-horse)](LICENSE)
[![Last commit](https://img.shields.io/github/last-commit/ToledoEM/polyglota-correct-horse)](https://github.com/ToledoEM/polyglota-correct-horse/commits/main)
[![Docs](https://img.shields.io/badge/docs-online-blue)](https://toledoem.github.io/polyglota-correct-horse/)

<p align="center"><strong>You speak more than one language. Your passphrase should too.</strong></p>

A self-hosted passphrase generator based on [XKCD 936](https://xkcd.com/936/) ("correct horse battery staple"), with word lists in 22 languages. Run it in Docker or as a Home Assistant add-on.

- Pick from 25 word lists or import your own `.txt`. When you mix languages, you can weight them by list size or give each an equal share.
- Set the number of words, the separator, capitals and symbols. There is also a math style, with a new layout each time: `MOD(word1,word2)*word3=word4-word5`.
- See the entropy of your settings and how long it would take to try all combinations.
- Copy the passphrases or download them as `.txt`, then open your password manager from the same page.
- Choose one of seven themes, in light or dark. Under Settings you can underline each word in a colour for its language; copied text stays plain.

Your browser makes the passphrases. They are never sent to the server, logged or stored.

Try the [web demo](https://toledoem.github.io/polyglota-correct-horse/demoapp/) without installing anything. It has no random.org option, and it counts visits with GoatCounter and Cloudflare.

## Motivation

I use Vaultwarden on my homelab, but I wanted to create passphrases with more than the default dictionary, the EFF word list is hard-coded into the Bitwarden web vault and other clients, so way too much work [Github Issue](https://github.com/dani-garcia/vaultwarden/discussions/4380) 

> [!NOTE]
> I know that the word is spelled *poliglota*, *polyglot*, *poliglotta*, *polyglotte*, *polyglott* ... and more, but never *polyglota* 

## Run with Docker

```sh
docker compose up -d --build
```

Open <http://127.0.0.1:8087>. To reach it from other machines, change the port line in `docker-compose.yml` to `"8087:8000"`. The app has no login. The only private thing on the server is the optional random.org key, which it never sends to the browser.

<!-- --8<-- [start:settings] -->

| Variable | Purpose |
|---|---|
| `RANDOM_ORG_API_KEY` | Optional key from [api.random.org](https://api.random.org), shared by everyone who opens the app. Without it, the app asks each user for a key. |
| `RANDOM_ORG_API_KEY_FILE` | Same, read from a file that contains only the key (Docker secrets). |
| `PASSWORD_MANAGER_URL` | Default address of the button that opens your password manager. |

Set them in `.env` (see `.env.example`).

<!-- --8<-- [end:settings] -->

## Run in Home Assistant

[![Add this repository to Home Assistant](https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg)](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2FToledoEM%2Fpolyglota-correct-horse%23release)

1. Use the button, or go to Settings > Apps > App store > ⋮ > Repositories and add `https://github.com/ToledoEM/polyglota-correct-horse#release`. Keep `#release` at the end: that branch only has published versions.
2. Install **polyglota correct horse** and start it.
3. Open it from the sidebar. It uses ingress, so it needs no open port.

## Entropy

<!-- --8<-- [start:entropy] -->

The entropy figure assumes an attacker who knows your word lists and all your settings. With `N` different words selected, each word adds `log2(N)` bits: 11 for a 2,048-word list, 12.9 for 7,776 words.

| Between words | Extra bits (`g` gaps, `k` symbols) |
|---|---|
| Separator only | 0 |
| Separator and two symbols | `log2(g(g-1)/2 · k²)` |
| Random symbols | `g · log2(k + k²)` |
| Math, `m` words | `log2(L) + 2(m-2)`, for `L` ways to place the `=`, brackets and functions. The optional number counts as one more word in `m` and adds `log2(99m)` |

If you select two or more languages, the Word lists page shows a **Language mix** switch. The default, "By list size", gives every word the same chance. That yields the most entropy, but a bigger list turns up more often.

"Equal per language" picks a language at random for each word, then a word from it. Several lists of one language count as one language, and an imported list counts as its own. If a word exists in more than one language, the app keeps it in only one of them. The page then shows the worst case: `log2(L · n)` bits per word, for `L` languages with `n` words in the smallest. A short passphrase can still miss a language.

For example, five words from the large English list and Spanish give 66 bits by list size, with 79% of the words in English. With equal shares they give 60 bits.

You can write the words in Title, camelCase, iNVERSE, last letter, ALL CAPS, alternating words, alternating letters or random capitals. Only random capitals add entropy: 1 bit per word, or none if a selected list has no upper and lower case. The ratings are Weak below 50 bits, Fair below 65, Strong below 80 and Very strong from 80.

For a second opinion, turn on [zxcvbn-ts](https://github.com/zxcvbn-ts/zxcvbn) under Settings. It looks for patterns and common English words but does not know most of these lists, so it can rate a passphrase too high.

<!-- --8<-- [end:entropy] -->

## Randomness

<!-- --8<-- [start:randomness] -->

By default the numbers come from the browser's `crypto.getRandomValues`. Under Settings you can mix in numbers from random.org. This needs an API key: register at [api.random.org/dashboard](https://api.random.org/dashboard) to get one. The app asks for your key and checks it, then keeps it in your browser. The browser sends the key only to your server, which uses it to call random.org and does not store it. If you set a key on the server instead, it works for everyone who opens the app.

Either way, the browser combines the random.org numbers with its own (XOR), so neither random.org nor the server can work out a passphrase. One request covers several lists: the page keeps the spare numbers in memory, uses each one once and loses them when you reload. If random.org fails, the page says so and uses the browser alone.

<!-- --8<-- [end:randomness] -->

## Word lists

| Language | Lists (words) |
|---|---|
| Català | Diceware (7,675) |
| Čeština | Diceware (6,830), BIP39 (2,048) |
| Deutsch | dys2p (7,776) |
| Ελληνικά | Diceware (6,709) |
| English | EFF long (7,772), BIP39 (2,048) |
| Español | BIP39 (2,048) |
| Euskara | Diceware (6,859) |
| Français | Tails (7,775), BIP39 (2,048) |
| עברית | Diceware (7,776) |
| Magyar | Diceware (6,859) |
| Italiano | BIP39 (2,048) |
| 日本語 | BIP39 (2,048) |
| 한국어 | BIP39 (2,048) |
| Latin | Diceware (7,776) |
| Te reo Māori | Diceware (7,752) |
| Norsk | Diceware (6,860) |
| Português | BIP39 (2,048) |
| Română | Diceware (7,540) |
| Slovenčina | Diceware (7,283) |
| Українська | Diceware (7,689) |
| 简体中文 | BIP39 (2,048) |
| 繁體中文 | BIP39 (2,048) |

You can find the sources and licences in [NOTICE](NOTICE), in `web/public/wordlists/index.json` and on the Word lists page. The repo leaves out lists whose authors state no licence, but you can import them yourself.

### Check the lists

<!-- --8<-- [start:check-lists] -->

`index.json` holds the SHA-256 of every list, and `index.json.asc` is its PGP signature. The public key is [`web/public/wordlists/signing-key.asc`](https://github.com/ToledoEM/polyglota-correct-horse/blob/main/web/public/wordlists/signing-key.asc), with this fingerprint:

```
A9C1 C4AB F1E4 ACD3 286A  B8E1 CC65 C03F EE4B B104
```

To check the signature and every hash:

```sh
docker run --rm -v "$PWD:/w" -w /w python:3.15-slim-bookworm python scripts/build_wordlists.py --check
```

The signature shows that the lists have not changed since the maintainer signed them. It does not show who wrote them: of all the sources, only the Latin list came with a signature from upstream, and the build script checks it. The script also compares each download with a pinned SHA-256 and checks that dice numbers are complete and in order. `--verify-sources` downloads everything again and compares it with the bundled files.

<!-- --8<-- [end:check-lists] -->

### Import a list

Use a UTF-8 `.txt` file with one word per line, plain or dice-numbered (`11111 word`), up to 5 MB. The app skips duplicates, lines starting with `#` and entries that are not plain words. The list stays in your browser.

- To build a list from your own words, see [Make a custom word list](CUSTOM-WORDLIST.md).
- For lists in other languages, see Arnold Reinhold's [Diceware-word-lists](https://github.com/agreinhold/Diceware-word-lists). Download a plain-text list with one word per line, rename it if its name doesn't end in `.txt`, and import it. PDF and HTML files and lists with extra columns don't work. The repo states no licence.

### Make a list for another language

1. Start from a word frequency list with an open licence.
2. Keep common words of 3 to 9 letters.
3. Remove names, abbreviations, offensive words and words that look alike.
4. If you can, keep only words whose first four or five letters are unique.
5. Cut the list to 2,048 words (11 bits each) or 7,776 (12.9 bits each).

To bundle a list, add its source, licence, author, SHA-256 and dice order to `scripts/build_wordlists.py` and run it:

```sh
docker run --rm -v "$PWD:/w" -w /w python:3.15-slim-bookworm python scripts/build_wordlists.py
```

The script then prints the `gpg` command that signs the new `index.json`. Only the maintainer can sign it, and `--check` fails until then.

## Development

Everything runs in Docker.

```sh
docker build --target web-test .      # lint and test the UI
docker build --target server-test .   # lint and test the server
docker build --target ha-addon --build-arg BUILD_VERSION=0.1.2 -t pch-ha-addon:dev . && scripts/smoke_addon.sh pch-ha-addon:dev   # run the Home Assistant image like Supervisor does
docker run --rm -v "$PWD:/w" -w /w python:3.15-slim-bookworm python scripts/test_wordlists.py   # test the word list checks
```

After a change, `docker compose up -d --build` rebuilds and restarts the app.

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

[Apache-2.0](LICENSE). Word lists and the [Intel One Mono](https://github.com/intel/intel-one-mono) and [Inter](https://github.com/rsms/inter) fonts (OFL-1.1) keep their own licences, listed in [NOTICE](NOTICE).
