---
title: polyglota correct horse
description: A self-hosted passphrase generator with word lists in 22 languages
hide:
  - navigation
---

![polyglota correct horse logo](assets/logo-light.png#only-light){ width="180" }
![polyglota correct horse logo](assets/logo-dark.png#only-dark){ width="180" }

# Polyglota Correct Horse

    
**You speak more than one language. Your passphrase should too.**

*Polyglota correct horse* is a passphrase generator you host yourself. It picks random words from lists in 22 languages, and you can mix languages in one passphrase. Run it with Docker or as a Home Assistant add-on.

Your browser makes the passphrases. The app never sends them to a server, logs them or stores them.

Try the [web demo](https://toledoem.github.io/polyglota-correct-horse/demoapp/) without installing anything. It has no random.org option, and it counts visits with GoatCounter and Cloudflare.

[View on GitHub](https://github.com/ToledoEM/polyglota-correct-horse){ .md-button .md-button--primary }

## Motivation

I use Vaultwarden on my homelab, but I wanted to create passphrases with more than the default dictionary, the EFF word list is hard-coded into the Bitwarden web vault and other clients, so way too much work [Github Issue](https://github.com/dani-garcia/vaultwarden/discussions/4380) 

The idea comes from [XKCD 936](https://xkcd.com/936/): four random words, "correct horse battery staple", are easier to remember and harder to guess than a short password full of swapped letters and symbols. 

Passphrases are older than the comic. The modern concept is believed to have been invented by Sigmund N. Porter, who described it in 1982 in [A password extension for improved human factors](https://doi.org/10.1016/0167-4048%2882%2990025-6), *Computers & Security* 1(1), 54–56.

## Words you can remember come first

A passphrase you have to type from memory is only useful if you remember it. Choose words you know, in languages you speak, and add another word when you want more strength.

These figures use the large English list and assume an attacker who knows the list and all your settings:

| Passphrase | Entropy | Rating in the app |
|---|---|---|
| 5 words | 65 bits | Fair |
| 5 words and two symbols | 74 bits | Strong |
| 6 words | 78 bits | Strong |
| 7 words | 90 bits | Very strong |

A sixth word adds more than two random symbols do, and you don't have to remember which symbols they were or where they go.
The [EFF](https://www.eff.org/dice), which made the large English list, recommends at least six words from a list of this size.

Let the app pick the words. A phrase you make up yourself, or a line from a song, is much easier to guess than these figures suggest. If you don't like a result, add a word instead of swapping one for a favourite.

### Does mixing languages help?

Yes. An attack that tries only English lists can't find a passphrase with a word that isn't on them, and an attacker who doesn't know your languages has more combinations to try.

Treat that as a bonus, because your languages may be easy to guess. Choose the number of words as if the attacker knew them. The entropy shown in the app already assumes this.

### Symbols, capitals and numbers

Many sites still ask for a capital, a number or a symbol. The app has these options so you can meet such rules. Leave them off when a site doesn't ask.

Current [NIST guidance](https://pages.nist.gov/800-63-4/sp800-63b.html) tells sites not to require mixtures of character types.

## Always use a password manager

Use a password manager for all your accounts, with a different password for each one. If one site leaks yours, the others stay safe.

You then need to remember very few passphrases: the one that opens the password manager, and perhaps the one for your computer. Make those here. For the rest, save whatever you generate in the manager and let it fill them in.

The app has a button that opens your password manager. You can set it to Bitwarden, 1Password, Proton Pass or the address of your own server.

## Run it

### Docker

```sh
git clone https://github.com/ToledoEM/polyglota-correct-horse.git
cd polyglota-correct-horse
docker compose up -d --build
```

Open <http://127.0.0.1:8087>. The app has no login, and by default only your own machine can reach it.

### Home Assistant

1. Go to Settings > Apps > App store > ⋮ > Repositories and add `https://github.com/ToledoEM/polyglota-correct-horse#release`. Keep `#release` at the end.
2. Install **polyglota correct horse** and start it.
3. Open it from the sidebar.

## Read more

- [Paranoid mode](paranoid.md) lists extra precautions for the passphrases that matter most.
- [Reference](reference.md) covers server settings, entropy formulas, random.org and how to check the signed word lists.
- [Make a custom word list](custom-wordlist.md) explains how to build a list from your own words.
- [Sources and licences](licences.md) lists the source and licence of each word list.
- The [README](https://github.com/ToledoEM/polyglota-correct-horse#readme) also covers the bundled lists and development.
