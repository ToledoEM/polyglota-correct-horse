# Contributing

## One-time setup

Turn on the repo's git hooks. They check commit messages:

```sh
git config core.hooksPath .githooks
```

## Branches

- **`main`** is where work lands. Branch from it and open your PR against it.
- **`release`** is what Home Assistant installs follow. The release workflow moves it, so never open a PR into it.
- **Name your branch `<type>/<short-slug>`**, using the same types as commit messages: `feat/`, `fix/`, `refactor/`, `perf/`, `docs/`, `test/`, `chore/`, `build/`, `ci/`, `style/`, `revert/`.

## Commit messages

[Conventional Commits](https://www.conventionalcommits.org/): `type(scope): imperative summary`, at most 72 characters, no trailing period. A body is optional: one or two sentences of why, at most 5 lines and 150 characters. The full rules are in [`.githooks/commit-lint.sh`](.githooks/commit-lint.sh).

## Pull requests

- Fill in the PR template, especially **Network calls** and **Debt or workarounds**.
- Keep PRs small and focused.
- CI checks commit messages, the UI and server tests, the word lists, both images and the add-on configuration. It also runs the Home Assistant image like Supervisor does, with its AppArmor profile, on amd64 and arm64. All must pass.

## Rules for this project

- Passphrases must never leave the browser or be stored.
- Random choices go through `Rng` in `web/src/lib/rng.ts`. Lint rejects `Math.random`.
- A new way to build passphrases needs an entropy formula and a case in the test that counts every possible output.
- A word list needs a licence stated by its author, plus the SHA-256 and dice order of its source file in `scripts/build_wordlists.py`. The maintainer signs `index.json` again before the merge.

## Releases

1. On a branch from `main`, set the version in `server/pyproject.toml`, `server/app/main.py`, `web/package.json` (plus `web/package-lock.json`) and `polyglota_correct_horse/config.yaml`. Add a section with a date to `CHANGELOG.md` (`## [0.2.0] - 2027-01-31`) and copy the file to `polyglota_correct_horse/`. Merge to `main`.
2. Tag the merged commit and push the tag:

    ```sh
    git switch main && git pull
    git tag v0.2.0 && git push origin v0.2.0
    ```

3. `docker.yml` checks that the tag is on `main` and matches the version files. It runs all tests, publishes and signs both images for amd64 and arm64, then pulls them without a login and runs the Home Assistant one. Only if that works does it create the GitHub release and move the `release` branch to the tag.

If a run fails for a temporary reason, re-run the failed jobs. If the code is the problem, fix it on `main`, bump to the next patch version and tag that.

The docs site doesn't need a release: it updates when a change to it is merged into `main`.

GitHub may create the two packages as private. The first release then stops at **Verify**: make both packages public in their settings and re-run the failed jobs.

## License

By submitting a contribution you agree that it is licensed under [Apache-2.0](LICENSE).
