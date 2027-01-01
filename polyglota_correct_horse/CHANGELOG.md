# Changelog

Format: [Keep a Changelog](https://keepachangelog.com). Versions follow [SemVer](https://semver.org).

## [Unreleased]

### Added

- A [web demo](https://toledoem.github.io/polyglota-correct-horse/demoapp/) on GitHub Pages, without random.org. It counts visits and opens with a notice that it is a demo.

## [0.1.2] - 2026-12-25

### Added

- Links to the docs and the GitHub repository at the top right of every page.

## [0.1.1] - 2026-12-23

### Changed

- The math style draws a new layout for each passphrase: `+ - * /`, brackets, `MOD`, `DIV`, `MIN` and `MAX`, with the `=` in any position. It no longer writes an exponent.
- The optional number in the math style goes from 1 to 99 and can come before or after any word.

### Fixed

- Error answers from the server hold only fixed texts. An error code from random.org now goes only to the server log.

## [0.1.0] - 2026-12-22

### Added

- Passphrase generator that runs in the browser: 3 to 12 words, 1 to 10 passphrases, separator, nine capital styles, and random, two-symbol and math styles, each with a live example.
- 25 word lists in 22 languages, which can be mixed by list size or with an equal share per language, and import of `.txt` lists.
- PGP signature for the bundled word lists. The build checks each source against a pinned SHA-256 and checks the order of its dice numbers.
- Entropy, time to try all combinations, and an optional zxcvbn check.
- Optional random.org randomness, mixed with the browser's own. The app asks for the API key and checks it. One request covers several lists, and no number is used twice.
- Copy, copy all, `.txt` download and a configurable password manager button.
- Seven themes, in light, dark or system mode, and optional underlines in a colour per language.
- A moving background network that links "correct horse battery staple" in 11 languages by language and meaning. It stands still if your system asks for reduced motion.
- Horse logo in light and dark versions, for the app, the browser tab and the add-on.
- Docker image and Home Assistant add-on with ingress, both signed with Cosign.
