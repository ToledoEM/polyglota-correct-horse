# Paranoid mode

Most setups don't need any of this. Generate your passphrase, save them in your password manager and move on.

This page is for the few that want to be sure sure.

## Checklist

1. Use a device you trust and a browser profile without extensions.
2. Open the app on the machine that runs it, or over HTTPS.
3. Check the signatures of the image and the word lists after your install.
4. Use at least seven words from a large list.
5. Type the passphrase instead of copying it, and don't download it.
6. Close the window when you finish.

## What the app already does

- Your browser makes the passphrases with `crypto.getRandomValues`. The app never sends or stores them.
- Its Content-Security-Policy tells the browser to run scripts and make background requests only from and to the app's own server.
- The server keeps no access log.
- With the supplied `docker-compose.yml`, the container has a read-only file system and no Linux capabilities, and only your own machine can reach it.

## What it can't protect you from

Your browser runs the code that the server sends. If someone changes the image, the server or a proxy in front of it, the page can look the same and leak what it generates.

Malware on your device can read the screen, the keyboard and the clipboard. A browser extension with access to the page can read the passphrases on it.

## Before you generate

### Device and browser

Use an updated device that you control. Create a separate browser profile and install no extensions in it. A private window alone is not enough, because you may have allowed some extensions to run there.

### Connection

The safest address is `http://127.0.0.1:8087`, on the machine that runs the app. Nothing crosses the network.

From another machine, use HTTPS or an SSH tunnel:

```sh
ssh -L 8087:127.0.0.1:8087 user@server
```

Then open `http://127.0.0.1:8087` on your side.

Over plain HTTP, someone listening on the network can't see your passphrases, because they never leave the browser. Someone who can alter the traffic can change the page's code, though, and a random.org key you type in the app can be read on the way. A VPN protects the connection only as far as the VPN server.

Don't put your own server on the public internet. The app has no login. Visitors can't see your passphrases, but they can use up the quota of a random.org key set on the server. :-)

### Web demo

Don't use the [web demo](https://toledoem.github.io/polyglota-correct-horse/demoapp/) for passphrases that need this page. It makes them in your browser too, but:

- It loads scripts from GoatCounter and Cloudflare to count visits. The app sends them no passphrases, but a script on the page could read them.
- You trust GitHub, and this project's workflow, to deliver unchanged code. There is no signature to check.
- GitHub Pages can't send security headers, so another site could show the demo in a frame.
- Other project sites under `toledoem.github.io` share its browser storage, so their code could read your settings and imported word lists. Passphrases are not stored.

### Image

Published images are signed with [Cosign](https://docs.sigstore.dev/cosign/verifying/verify/). This checks that the project's release workflow built the image:

```sh
docker run --rm ghcr.io/sigstore/cosign/cosign:v3.0.6 verify \
  ghcr.io/toledoem/polyglota-correct-horse:latest \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com \
  --certificate-identity "https://github.com/ToledoEM/polyglota-correct-horse/.github/workflows/docker.yml@refs/heads/release"
```

The output includes a `docker-manifest-digest`. Run that exact image, since a tag such as `latest` can move:

```sh
docker run -d --read-only --cap-drop ALL --security-opt no-new-privileges:true \
  -p 127.0.0.1:8087:8000 \
  ghcr.io/toledoem/polyglota-correct-horse@sha256:<digest>
```

`docker compose up -d --build` builds the image from the source you cloned, so there is no signature to check. In that case, you are trusting the source code and the packages it downloads.

### Word lists

The bundled lists are signed too, but the browser doesn't check the signature. [Check them yourself](reference.md#check-the-word-lists) in the cloned repository.

If you import a list, compare the number of words the app reports with the number you expect. Entropy depends on how many different words there are. Words that look alike don't lower it, but they are easy to mistype.

## While you generate

Seven words from the large English list give 90 bits, which the app rates "Very strong". That figure assumes an attacker who knows the list and your settings. Take the first passphrase in the list. Picking the one you like best makes it a little easier to guess.

random.org helps only if your browser's own randomness is weak. It does nothing against a tampered page.

Check who and what can see the screen: people, cameras, screen sharing, and tools that take screenshots.

## After you generate

- Clipboard history, clipboard managers and sync between devices can keep a copy after you clear the clipboard. Type the passphrase, or turn those features off before you copy it.
- **Download .txt** saves an unencrypted file, and your backup or cloud storage may copy it. Don't use it for these passphrases.
- The server can set the address behind the button that opens your password manager. Check the address bar before you type a master passphrase, or use your own bookmark.
- Keep a paper copy of the master passphrase in a safe place. You may not be able to recover the password manager without it.
- Turn on two-factor authentication in the password manager.

## Without a computer

Real dice and a printed word list need no browser, server or network. The EFF explains [how to make a passphrase with dice](https://www.eff.org/dice).
