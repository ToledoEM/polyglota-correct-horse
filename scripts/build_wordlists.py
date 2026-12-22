#!/usr/bin/env python3
"""Download, clean and index the bundled word lists.

    python scripts/build_wordlists.py          # rebuild every list
    python scripts/build_wordlists.py --check  # verify files on disk, offline

Run it in Docker, see README.md.

Output: web/public/wordlists/<id>.txt (UTF-8 NFC, LF, one word per line) and
index.json (licence, attribution, source, word count, SHA-256).

Only lists whose authors state a licence belong here. Sources are pinned to a
commit or to a fixed web.archive.org snapshot. Standard library only.
"""

from __future__ import annotations

import hashlib
import json
import re
import sys
import unicodedata
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "web" / "public" / "wordlists"
MIN_WORDS = 1296

GH = "https://raw.githubusercontent.com"
BIPS = f"{GH}/bitcoin/bips/0920e60638546bbb982dd5f2b7ad21a9f4617ea6/bip-0039"
WAYBACK = "https://web.archive.org/web/2024id_/https://theworld.com/~reinhold"

DICE = re.compile(r"^[1-6]{4,7}[\s.:,]+")
# RTF escapes in the Hebrew list: \uN followed by an optional fallback character.
RTF_UNICODE = re.compile(r"\\u(-?\d+) ?")


@dataclass(frozen=True)
class Source:
    id: str
    language: str
    name: str
    licence: str
    attribution: str
    homepage: str
    url: str
    script: str  # Unicode name prefix(es) every letter must have, "|"-separated
    encoding: str = "utf-8"
    rtf: bool = False


def bip39(id_: str, language: str, file: str, script: str = "LATIN") -> Source:
    return Source(
        id=id_,
        language=language,
        name="BIP39",
        licence="MIT",
        attribution="BIP-0039 authors and word list contributors",
        homepage="https://github.com/bitcoin/bips/blob/master/bip-0039/bip-0039-wordlists.md",
        url=f"{BIPS}/{file}.txt",
        script=script,
    )


SOURCES = [
    bip39("cs-bip39", "Čeština", "czech"),
    bip39("en-bip39", "English", "english"),
    bip39("es-bip39", "Español", "spanish"),
    bip39("fr-bip39", "Français", "french"),
    bip39("it-bip39", "Italiano", "italian"),
    bip39("ja-bip39", "日本語", "japanese", "HIRAGANA"),
    bip39("ko-bip39", "한국어", "korean", "HANGUL"),
    bip39("pt-bip39", "Português", "portuguese"),
    bip39("zh-hans-bip39", "简体中文", "chinese_simplified", "CJK"),
    bip39("zh-hant-bip39", "繁體中文", "chinese_traditional", "CJK"),
    Source(
        "en-eff", "English", "EFF long", "CC-BY-4.0",
        "Electronic Frontier Foundation",
        "https://www.eff.org/deeplinks/2016/07/new-wordlists-random-passphrases",
        "https://www.eff.org/files/2016/07/18/eff_large_wordlist.txt", "LATIN",
    ),
    Source(
        "de-dys2p", "Deutsch", "dys2p", "CC0-1.0", "dys2p",
        "https://github.com/dys2p/wordlists-de",
        f"{GH}/dys2p/wordlists-de/6ef31b9aefb8735a7b066592393d12843ec502cd/de-7776-v1.txt",
        "LATIN",
    ),
    Source(
        "fr-tails", "Français", "Tails", "CC0-1.0", "Tango (Tails)",
        "https://theworld.com/~reinhold/diceware.html",
        f"{WAYBACK}/wordlist_fr_7776.txt", "LATIN",
    ),
    Source(
        "cs-diceware", "Čeština", "Diceware", "GPL", "Vladimír Sedmík",
        "https://theworld.com/~reinhold/diceware.html",
        f"{WAYBACK}/diceware_wordlist_cz.txt", "LATIN",
    ),
    Source(
        "eu-diceware", "Euskara", "Diceware", "CC-BY-4.0", "Aitor Fraile Azcue",
        "https://theworld.com/~reinhold/diceware.html",
        f"{WAYBACK}/diceware-eu.txt", "LATIN",
    ),
    Source(
        "la-diceware", "Latin", "Diceware", "CC-BY", "Sebastian Możejko",
        "https://theworld.com/~reinhold/diceware.html",
        f"{WAYBACK}/diceware_latin.txt.asc", "LATIN",
    ),
    Source(
        "he-diceware", "עברית", "Diceware", "CC-BY-4.0", "Diceware page (author not named)",
        "https://theworld.com/~reinhold/diceware.html",
        f"{WAYBACK}/diceware_hebrew.rtf", "HEBREW", rtf=True,
    ),
    Source(
        "ca-diceware", "Català", "Diceware", "CC-BY-4.0", "Marcel Hernandez",
        "https://github.com/Jautenim/diceware-cat",
        f"{GH}/Jautenim/diceware-cat/ba71c1d5238cdff371e70d995d2a6f82c46122b9/cat-wordlist-utf8.txt",
        "LATIN",
    ),
    Source(
        "hu-diceware", "Magyar", "Diceware", "CC-BY-SA-4.0", "Soma Lucz",
        "https://github.com/luczsoma/HungarianDiceware",
        f"{GH}/luczsoma/HungarianDiceware/ab88231d4e3ef6e9aaca0077406323ff90794bd4/hungarian-diceware.txt",
        "LATIN",
    ),
    Source(
        "ro-diceware", "Română", "Diceware", "GPL-3.0", "Danciu",
        "https://github.com/danciu/diceware.ro",
        f"{GH}/danciu/diceware.ro/388042a2aa1164bfb22236eb2c9d9e3b278fdeea/lists/diceware-ro-ascii-7.txt",
        "LATIN",
    ),
    Source(
        "sk-diceware", "Slovenčina", "Diceware", "MIT", "jtomori",
        "https://github.com/jtomori/diceware_slovak",
        f"{GH}/jtomori/diceware_slovak/e3ca136aceb30a4115e14557962d3b149724153d/diceware_sk_5_rolls",
        "LATIN",
    ),
    Source(
        "uk-diceware", "Українська", "Diceware", "MIT", "git-leaf",
        "https://github.com/git-leaf/diceware-ua",
        f"{GH}/git-leaf/diceware-ua/ce291bc0c6fd714267a75abde07e72f8e3115e1b/wordlists/diceware_ua_uk_long/diceware_ua_uk_long.txt",
        "CYRILLIC",
    ),
    Source(
        "el-diceware", "Ελληνικά", "Diceware", "MIT", "kalpetros",
        "https://github.com/kalpetros/greek-dictionary",
        f"{GH}/kalpetros/greek-dictionary/3bcf2cfb1f84bd315c49ab8970eb14412a718cb2/files/el_diceware_numbered.txt",
        "GREEK",
    ),
    Source(
        "mi-diceware", "Te reo Māori", "Diceware", "CC-BY", "Rangi Kemara",
        "https://github.com/Taipo/MaoriDiceware",
        f"{GH}/Taipo/MaoriDiceware/38f88021bef626d6c7c165f19b968180d5563958/diceware_maori.txt", "LATIN",
    ),
    Source(
        "nb-diceware", "Norsk", "Diceware", "CC-BY", "Willy T. Koch",
        "https://theworld.com/~reinhold/diceware.html",
        f"{GH}/mgumz/diceware/3e9aef9a865524f09a42c469241652a83bfd27cf/lists/diceware_no.txt",
        "LATIN",
    ),
]


def rtf_to_text(raw: str) -> str:
    """Table cells of the Hebrew RTF: 'NNNNN\\cell' then the word as \\uN escapes."""
    raw = re.sub(r"\\uc0", "", raw)
    raw = RTF_UNICODE.sub(lambda m: chr(int(m.group(1)) % 65536), raw)
    raw = raw.replace("\n", "").replace("\r", "")
    raw = re.sub(r"\\row\b", "\n", raw)
    raw = re.sub(r"\\cell\b", " ", raw)
    return re.sub(r"\\[a-z*]+-?\d* ?|[{}]", "", raw)


def is_word(word: str, script: str) -> bool:
    """Letters of the expected script only; combining marks may follow a letter."""
    prefixes = tuple(script.split("|"))
    letters = 0
    for ch in word:
        if unicodedata.category(ch).startswith("M"):
            continue
        if ch == "ー":  # Japanese long vowel mark
            continue
        if not unicodedata.category(ch).startswith("L"):
            return False
        if not unicodedata.name(ch, "").startswith(prefixes):
            return False
        letters += 1
    # Several Diceware lists pad with every two-letter pair ("aa", "tl"): not words.
    return letters >= {"LATIN": 3, "HEBREW": 2, "GREEK": 2, "CYRILLIC": 2}.get(script, 1)


def clean(text: str, source: Source) -> list[str]:
    diced = sum(1 for line in text.splitlines() if DICE.match(line.strip())) >= MIN_WORDS
    seen: set[str] = set()
    words: list[str] = []
    for line in text.splitlines():
        line = line.strip().lstrip("\ufeff")
        if diced and not DICE.match(line):
            continue  # headers, comments, PGP signatures
        fields = DICE.sub("", line).split()
        if not fields:
            continue
        word = unicodedata.normalize("NFC", fields[0])
        key = word.casefold()
        if key in seen or not is_word(word, source.script):
            continue
        seen.add(key)
        words.append(word.lower())
    return words


def fetch(source: Source) -> bytes:
    request = urllib.request.Request(source.url, headers={"User-Agent": "wordlist-builder"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(request, timeout=30) as response:  # noqa: S310
                return response.read()
        except OSError:
            if attempt == 2:
                raise
    raise AssertionError("unreachable")


def build(source: Source) -> dict | str:
    try:
        raw = fetch(source)
    except OSError as error:
        return f"{source.id}: download failed ({error})"
    text = raw.decode(source.encoding, errors="replace")
    if source.rtf:
        text = rtf_to_text(raw.decode("latin-1"))
    words = clean(text, source)
    if len(words) < MIN_WORDS:
        return f"{source.id}: only {len(words)} usable words"
    data = ("\n".join(words) + "\n").encode()
    (OUT / f"{source.id}.txt").write_bytes(data)
    return {
        "id": source.id,
        "language": source.language,
        "name": source.name,
        "words": len(words),
        "licence": source.licence,
        "attribution": source.attribution,
        "homepage": source.homepage,
        "source": source.url,
        "sha256": hashlib.sha256(data).hexdigest(),
    }


def check() -> list[str]:
    problems: list[str] = []
    index = json.loads((OUT / "index.json").read_text("utf-8"))
    if {entry["id"] for entry in index} != {path.stem for path in OUT.glob("*.txt")}:
        problems.append("index.json and the .txt files do not match")
    for entry in index:
        data = (OUT / f"{entry['id']}.txt").read_bytes()
        words = data.decode("utf-8").splitlines()
        if hashlib.sha256(data).hexdigest() != entry["sha256"]:
            problems.append(f"{entry['id']}: SHA-256 differs")
        if len(words) != entry["words"] or len(words) < MIN_WORDS:
            problems.append(f"{entry['id']}: {len(words)} words, index says {entry['words']}")
        if len({w.casefold() for w in words}) != len(words):
            problems.append(f"{entry['id']}: duplicate words")
        if any(unicodedata.normalize("NFC", w) != w or w != w.strip() or not w for w in words):
            problems.append(f"{entry['id']}: not clean NFC")
        if not entry["licence"] or not entry["attribution"]:
            problems.append(f"{entry['id']}: licence or attribution missing")
    return problems


def main() -> int:
    if "--check" in sys.argv[1:]:
        problems = check()
        print("\n".join(problems) or "word lists OK")
        return 1 if problems else 0
    OUT.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(max_workers=6) as pool:
        results = list(pool.map(build, SOURCES))
    built = [result for result in results if isinstance(result, dict)]
    failed = [result for result in results if isinstance(result, str)]
    for entry in built:
        print(f"{entry['id']:16} {entry['words']:6}  {entry['licence']}")
    if failed:
        # Keep the existing index: a flaky mirror must not silently drop a list.
        print("\n".join(["", "NOT WRITTEN, fix or remove these sources:", *failed]))
        return 1
    built.sort(key=lambda entry: (entry["id"].split("-")[0], -entry["words"]))
    (OUT / "index.json").write_text(
        json.dumps(built, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
