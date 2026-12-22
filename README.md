<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="web/public/logo-dark.png">
    <img src="web/public/logo-light.png" alt="polyglota correct horse logo" width="180">
  </picture>
</p>

# polyglota correct horse

A self-hosted passphrase generator with word lists in many languages, after [XKCD 936](https://xkcd.com/936/) ("correct horse battery staple"). It runs in Docker or as a Home Assistant add-on.

- 25 word lists in 22 languages. Use one or mix several, by list size or with an equal share per language, or import your own `.txt`.
- Choose the number of words, separator, capitals and symbols, including a math style: `word1+word2+(word3/word4)^3=word5`.
- Shows the entropy of every setup and the time needed to try all combinations.
- Copy, download as `.txt`, and open your password manager.
- Seven themes in light or dark. Under Settings, you can underline each word in a colour for its language. Copied text stays plain.

Passphrases are made in your browser. They are never sent to the server, logged or stored.

## Run with Docker

```sh
docker compose up -d --build
```

Open <http://127.0.0.1:8087>. To reach it from other machines, change the port line in `docker-compose.yml` to `"8087:8000"`. There is no login, and nothing private on the server except the optional random.org key, which is never sent to the browser.

| Variable | Purpose |
|---|---|
| `RANDOM_ORG_API_KEY` | Optional key from [api.random.org](https://api.random.org), shared by everyone who opens the app. Without it, the app asks each user for a key. |
| `RANDOM_ORG_API_KEY_FILE` | Same, read from a file that contains only the key (Docker secrets). |
| `PASSWORD_MANAGER_URL` | Default address of the "Open password manager" button. |

Set them in `.env` (see `.env.example`).

## Run in Home Assistant

1. Settings → Apps → App store → ⋮ → Repositories, and add `https://github.com/ToledoEM/polyglota-correct-horse`.
2. Install **polyglota correct horse** and start it.
3. Open it from the sidebar. It uses ingress, so it needs no open port.

## Entropy

The figure assumes an attacker who knows the word lists and all your settings. With `N` different words selected, each word adds `log2(N)` bits: 11 for a 2,048-word list, 12.9 for 7,776 words.

| Between words | Extra bits (`g` gaps, `k` symbols) |
|---|---|
| Separator only | 0 |
| Separator and two symbols | `log2(g(g-1)/2 · k²)` |
| Random symbols | `g · log2(k + k²)` |
| Math | operators, bracket position, exponent and the optional number |

When you mix languages, **Language mix** on the Word lists page sets how words are drawn:

- **By list size** (default): every word has the same chance, so a bigger list appears more often. This gives the most entropy.
- **Equal per language**: each word first picks a language, then a word in it. Lists of the same language count as one language, and an imported list counts as its own. A word found in several languages is kept in one of them. The page shows the worst case, `log2(L · n)` bits per word for `L` languages, where `n` is the size of the smallest. A short passphrase can still miss a language.

Large English with Spanish, five words: 66 bits by list size (79% English), 60 bits with equal shares.

Capitals can be Title, camelCase, iNVERSE, last letter, ALL CAPS, alternating words, alternating letters or random. Only random capitals add entropy, 1 bit per word, unless a selected list has no upper and lower case. The ratings are Weak below 50 bits, Fair below 65, Strong below 80 and Very strong from 80.

The optional second opinion comes from [zxcvbn-ts](https://github.com/zxcvbn-ts/zxcvbn). It looks for patterns and common English words. It does not know most of these lists, so it can rate a passphrase too high.

## Randomness

The default source is the browser's `crypto.getRandomValues`. You can mix in random.org numbers under Settings, which asks for your API key and checks it. The key is stored in your browser and sent only to this server, which does not store it. A key set on the server works for everyone who opens the app. In both cases the browser combines the numbers with its own (XOR), so neither random.org nor the server can work out a passphrase. If random.org fails, the page says so and uses the browser alone.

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
| עברית | Diceware (7,775) |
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

Sources and licences are in [NOTICE](NOTICE), in `web/public/wordlists/index.json` and on the page itself. Lists whose authors state no licence are not included. Import those yourself.

### Import a list

Use a UTF-8 `.txt` file with one word per line, plain or dice-numbered (`11111 word`), up to 5 MB. Lines starting with `#`, duplicates and entries that are not plain words are skipped. The list stays in your browser.

### Make a list for another language

1. Start from a word frequency list with an open licence.
2. Keep common words of 3 to 9 letters.
3. Remove names, abbreviations, offensive words and words that look alike.
4. If you can, keep only words whose first four or five letters are unique.
5. Cut the list to 2,048 words (11 bits each) or 7,776 (12.9 bits each).

To bundle a list, add its source, licence and author to `scripts/build_wordlists.py` and run it:

```sh
docker run --rm -v "$PWD:/w" -w /w python:3.15-slim-bookworm python scripts/build_wordlists.py
docker run --rm -v "$PWD:/w" -w /w python:3.15-slim-bookworm python scripts/build_wordlists.py --check
```

## Development

Everything runs in Docker.

```sh
docker build --target web-test .      # lint and test the UI
docker build --target server-test .   # lint and test the server
```

After a change, `docker compose up -d --build` rebuilds and restarts the app.

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[Apache-2.0](LICENSE). Word lists and the [Intel One Mono](https://github.com/intel/intel-one-mono) and [Inter](https://github.com/rsms/inter) fonts (OFL-1.1) keep their own licences, see [NOTICE](NOTICE).
