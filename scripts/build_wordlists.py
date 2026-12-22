#!/usr/bin/env python3
"""Download, clean and index the bundled word lists.

    python scripts/build_wordlists.py                   # rebuild every list
    python scripts/build_wordlists.py --check           # verify files on disk, offline
    python scripts/build_wordlists.py --verify-sources  # download again and compare, writes nothing

Run it in Docker, see README.md.

Output: web/public/wordlists/<id>.txt (UTF-8 NFC, LF, one word per line) and
index.json (licence, attribution, source, word count, SHA-256). index.json.asc
signs index.json, and through its hashes every list.

Only lists whose authors state a licence belong here. Each download must match a
pinned SHA-256, and dice numbers must be complete and in order. Needs gpgv,
otherwise standard library only.
"""

from __future__ import annotations

import base64
import hashlib
import itertools
import json
import re
import subprocess
import sys
import tempfile
import unicodedata
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "web" / "public" / "wordlists"
MIN_WORDS = 1296
UPSTREAM_KEYS = Path(__file__).resolve().parent / "keys"
# Fingerprint of web/public/wordlists/signing-key.asc, also in README.md.
SIGNING_KEY = "A9C1C4ABF1E4ACD3286AB8E1CC65C03FEE4BB104"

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
    sha256: str = ""  # of the download, before cleaning
    # Dice numbers: "dice" counts up, "reversed" counts up with the digits read
    # right to left, "none" means the file has no numbers.
    order: str = "dice"
    swapped: tuple[str, str] | None = None  # two neighbours the author put the wrong way round
    signed_by: str = ""  # fingerprint of keys/<id>.asc, for clearsigned files


def bip39(id_: str, language: str, file: str, sha256: str, script: str = "LATIN") -> Source:
    return Source(
        id=id_,
        language=language,
        name="BIP39",
        licence="MIT",
        attribution="BIP-0039 authors and word list contributors",
        homepage="https://github.com/bitcoin/bips/blob/master/bip-0039/bip-0039-wordlists.md",
        url=f"{BIPS}/{file}.txt",
        script=script,
        sha256=sha256,
        order="none",
    )


SOURCES = [
    bip39(
        "cs-bip39", "Čeština", "czech",
        "7e80e161c3e93d9554c2efb78d4e3cebf8fc727e9c52e03b83b94406bdcc95fc",
    ),
    bip39(
        "en-bip39", "English", "english",
        "2f5eed53a4727b4bf8880d8f3f199efc90e58503646d9ff8eff3a2ed3b24dbda",
    ),
    bip39(
        "es-bip39", "Español", "spanish",
        "46846a5a0139d1e3cb77293e521c2865f7bcdb82c44e8d0a06a2cd0ecba48c0b",
    ),
    bip39(
        "fr-bip39", "Français", "french",
        "ebc3959ab7801a1df6bac4fa7d970652f1df76b683cd2f4003c941c63d517e59",
    ),
    bip39(
        "it-bip39", "Italiano", "italian",
        "d392c49fdb700a24cd1fceb237c1f65dcc128f6b34a8aacb58b59384b5c648c2",
    ),
    bip39(
        "ja-bip39", "日本語", "japanese",
        "2eed0aef492291e061633d7ad8117f1a2b03eb80a29d0e4e3117ac2528d05ffd", "HIRAGANA",
    ),
    bip39(
        "ko-bip39", "한국어", "korean",
        "9e95f86c167de88f450f0aaf89e87f6624a57f973c67b516e338e8e8b8897f60", "HANGUL",
    ),
    bip39(
        "pt-bip39", "Português", "portuguese",
        "2685e9c194c82ae67e10ba59d9ea5345a23dc093e92276fc5361f6667d79cd3f",
    ),
    bip39(
        "zh-hans-bip39", "简体中文", "chinese_simplified",
        "5c5942792bd8340cb8b27cd592f1015edf56a8c5b26276ee18a482428e7c5726", "CJK",
    ),
    bip39(
        "zh-hant-bip39", "繁體中文", "chinese_traditional",
        "417b26b3d8500a4ae3d59717d7011952db6fc2fb84b807f3f94ac734e89c1b5f", "CJK",
    ),
    Source(
        "en-eff", "English", "EFF long", "CC-BY-4.0",
        "Electronic Frontier Foundation",
        "https://www.eff.org/deeplinks/2016/07/new-wordlists-random-passphrases",
        "https://www.eff.org/files/2016/07/18/eff_large_wordlist.txt", "LATIN",
        sha256="addd35536511597a02fa0a9ff1e5284677b8883b83e986e43f15a3db996b903e",
    ),
    Source(
        "de-dys2p", "Deutsch", "dys2p", "CC0-1.0", "dys2p",
        "https://github.com/dys2p/wordlists-de",
        f"{GH}/dys2p/wordlists-de/6ef31b9aefb8735a7b066592393d12843ec502cd/de-7776-v1.txt",
        "LATIN",
        sha256="440fa02c65591328d6351435d3824c27b483a049f4eca0b13456d8c5090442e7",
        order="none",
    ),
    Source(
        "fr-tails", "Français", "Tails", "CC0-1.0", "Tango (Tails)",
        "https://theworld.com/~reinhold/diceware.html",
        f"{WAYBACK}/wordlist_fr_7776.txt", "LATIN",
        sha256="48014d49bbe0691fc82f0b6121f5e50db74b49501403571f80bd7b6e9fbbe022",
    ),
    Source(
        "cs-diceware", "Čeština", "Diceware", "GPL", "Vladimír Sedmík",
        "https://theworld.com/~reinhold/diceware.html",
        f"{WAYBACK}/diceware_wordlist_cz.txt", "LATIN",
        sha256="9f33f8df3883a820a146e7951a6fb455cb3700a507820ddb4b4312565546999c",
    ),
    Source(
        "eu-diceware", "Euskara", "Diceware", "CC-BY-4.0", "Aitor Fraile Azcue",
        "https://theworld.com/~reinhold/diceware.html",
        f"{WAYBACK}/diceware-eu.txt", "LATIN",
        sha256="a61f2a9c92a7195574e8989ef036b4b40ceff04707e1d44c27d53c8e113dee59",
    ),
    Source(
        "la-diceware", "Latin", "Diceware", "CC-BY", "Sebastian Możejko",
        "https://theworld.com/~reinhold/diceware.html",
        f"{WAYBACK}/diceware_latin.txt.asc", "LATIN",
        sha256="f3d7a4f107c84451644e3486dc622fb4f0b807fbda1d645369e07f6af98198e7",
        signed_by="1E910DEDE29F46D432456D0D568BA13FCB7A617E",
    ),
    Source(
        "he-diceware", "עברית", "Diceware", "CC-BY-4.0", "Diceware page (author not named)",
        "https://theworld.com/~reinhold/diceware.html",
        f"{WAYBACK}/diceware_hebrew.rtf", "HEBREW", rtf=True,
        sha256="09173c90493df747cd5d3fd1b934e23104a846b955412ae4594eb7124285c268",
    ),
    Source(
        "ca-diceware", "Català", "Diceware", "CC-BY-4.0", "Marcel Hernandez",
        "https://github.com/Jautenim/diceware-cat",
        f"{GH}/Jautenim/diceware-cat/ba71c1d5238cdff371e70d995d2a6f82c46122b9/cat-wordlist-utf8.txt",
        "LATIN",
        sha256="6506baba9c48e8119ba89573bbfc304457c1d8996d6d1dc89314749f2066f8bc",
    ),
    Source(
        "hu-diceware", "Magyar", "Diceware", "CC-BY-SA-4.0", "Soma Lucz",
        "https://github.com/luczsoma/HungarianDiceware",
        f"{GH}/luczsoma/HungarianDiceware/ab88231d4e3ef6e9aaca0077406323ff90794bd4/hungarian-diceware.txt",
        "LATIN",
        sha256="fdf2d547927779a91c684072d5c523d3f0186774ce3d1eb40c736ba571d7eb53",
    ),
    Source(
        "ro-diceware", "Română", "Diceware", "GPL-3.0", "Danciu",
        "https://github.com/danciu/diceware.ro",
        f"{GH}/danciu/diceware.ro/388042a2aa1164bfb22236eb2c9d9e3b278fdeea/lists/diceware-ro-ascii-7.txt",
        "LATIN",
        sha256="49810f3255244cf60fa6ae746e398272a97869c0a6898687ceed6ed42a4fab7a",
    ),
    Source(
        "sk-diceware", "Slovenčina", "Diceware", "MIT", "jtomori",
        "https://github.com/jtomori/diceware_slovak",
        f"{GH}/jtomori/diceware_slovak/e3ca136aceb30a4115e14557962d3b149724153d/diceware_sk_5_rolls",
        "LATIN",
        sha256="797f4d0cd03fdf8261f96d7c1239ae3857968c8f086e62497c11d8cbae11431c",
        order="reversed",
    ),
    Source(
        "uk-diceware", "Українська", "Diceware", "MIT", "git-leaf",
        "https://github.com/git-leaf/diceware-ua",
        f"{GH}/git-leaf/diceware-ua/ce291bc0c6fd714267a75abde07e72f8e3115e1b/wordlists/diceware_ua_uk_long/diceware_ua_uk_long.txt",
        "CYRILLIC",
        sha256="53580b540d5cdcdd6dec36b7efd75f6a6743e16522c4eb420dd8a41df33f9ada",
    ),
    Source(
        "el-diceware", "Ελληνικά", "Diceware", "MIT", "kalpetros",
        "https://github.com/kalpetros/greek-dictionary",
        f"{GH}/kalpetros/greek-dictionary/3bcf2cfb1f84bd315c49ab8970eb14412a718cb2/files/el_diceware_numbered.txt",
        "GREEK",
        sha256="28cc4f149ec84cac8eab4c269b682e294142ee11fc99dfa58c575385606fb146",
    ),
    Source(
        "mi-diceware", "Te reo Māori", "Diceware", "CC-BY", "Rangi Kemara",
        "https://github.com/Taipo/MaoriDiceware",
        f"{GH}/Taipo/MaoriDiceware/38f88021bef626d6c7c165f19b968180d5563958/diceware_maori.txt", "LATIN",
        sha256="03f5f097e3fb321d914dd2afb3b0a50ae30299e8ffc3904c05e5c1ad73190345",
        swapped=("31152", "31151"),
    ),
    Source(
        "nb-diceware", "Norsk", "Diceware", "CC-BY", "Willy T. Koch",
        "https://theworld.com/~reinhold/diceware.html",
        f"{GH}/mgumz/diceware/3e9aef9a865524f09a42c469241652a83bfd27cf/lists/diceware_no.txt",
        "LATIN",
        sha256="29df04fa21559e0a8f0132192fcd65e09af7a49ed192592d9a340934c786bdf4",
    ),
]


def rtf_to_text(raw: str) -> str:
    """Table cells of the Hebrew RTF: 'NNNNN\\cell' then the word as \\uN escapes."""
    raw = raw[raw.index("\\trowd") :]  # the file header would run into the first row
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


def dearmor(key: str) -> bytes:
    """gpgv reads binary keyrings only."""
    block = re.search(r"-----BEGIN PGP PUBLIC KEY BLOCK-----\n(?:[^\n]+\n)*\n(.+?)-----END", key, re.S)
    if not block:
        raise ValueError("no PGP public key")
    lines = [line for line in block.group(1).splitlines() if not line.startswith("=")]
    return base64.b64decode("".join(lines))


def verify_signature(key: Path, fingerprint: str, signature: bytes, data: bytes | None = None) -> bytes:
    """Return the signed bytes. Without `data`, `signature` is a clearsigned file."""
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        (folder / "key.gpg").write_bytes(dearmor(key.read_text("utf-8")))
        (folder / "signature.asc").write_bytes(signature)
        command = ["gpgv", "--homedir", tmp, "--status-fd", "1", "--keyring", str(folder / "key.gpg")]
        if data is None:
            command += ["--output", str(folder / "data"), str(folder / "signature.asc")]
        else:
            (folder / "data").write_bytes(data)
            command += [str(folder / "signature.asc"), str(folder / "data")]
        result = subprocess.run(command, capture_output=True, text=True, check=False)
        # The last field of VALIDSIG is the fingerprint of the primary key.
        signers = [
            line.split()[-1]
            for line in result.stdout.splitlines()
            if line.startswith("[GNUPG:] VALIDSIG ")
        ]
        if result.returncode or not fingerprint or signers != [fingerprint]:
            raise ValueError("no valid signature from the expected key")
        return (folder / "data").read_bytes()


def order_problem(text: str, source: Source) -> str | None:
    """Every dice number must be there once, in the order declared for the source."""
    lines = (line.strip().lstrip("\ufeff") for line in text.splitlines())
    numbers = [re.split(r"[^1-6]", line, maxsplit=1)[0] for line in lines if DICE.match(line)]
    expected: list[str] = []
    if source.order != "none":
        width = len(numbers[0]) if numbers else 5
        expected = ["".join(dice) for dice in itertools.product("123456", repeat=width)]
    if source.order == "reversed":
        expected = [number[::-1] for number in expected]
    if source.swapped:
        first = expected.index(source.swapped[1])
        expected[first : first + 2] = source.swapped
    for found, wanted in itertools.zip_longest(numbers, expected):
        if found != wanted:
            return f"dice numbers out of order: found {found}, expected {wanted}"
    return None


def verify_source(source: Source, raw: bytes) -> str:
    """Check a download and return its text."""
    digest = hashlib.sha256(raw).hexdigest()
    if digest != source.sha256:
        raise ValueError(f"download has SHA-256 {digest}, expected {source.sha256 or 'none set'}")
    if source.signed_by:
        raw = verify_signature(UPSTREAM_KEYS / f"{source.id}.asc", source.signed_by, raw)
    text = rtf_to_text(raw.decode("latin-1")) if source.rtf else raw.decode(source.encoding, errors="replace")
    if problem := order_problem(text, source):
        raise ValueError(problem)
    return text


def download(source: Source) -> list[str]:
    words = clean(verify_source(source, fetch(source)), source)
    if len(words) < MIN_WORDS:
        raise ValueError(f"only {len(words)} usable words")
    return words


def to_bytes(words: list[str]) -> bytes:
    return ("\n".join(words) + "\n").encode()


def build(source: Source) -> dict | str:
    try:
        words = download(source)
    except (OSError, ValueError) as error:
        return f"{source.id}: {error}"
    data = to_bytes(words)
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


def compare(source: Source) -> str | None:
    """Download again: does cleaning give exactly the bundled file?"""
    try:
        if to_bytes(download(source)) != (OUT / f"{source.id}.txt").read_bytes():
            return f"{source.id}: bundled file differs from its source"
    except (OSError, ValueError) as error:
        return f"{source.id}: {error}"
    return None


def signature_problem(folder: Path = OUT) -> str | None:
    try:
        verify_signature(
            folder / "signing-key.asc",
            SIGNING_KEY,
            (folder / "index.json.asc").read_bytes(),
            (folder / "index.json").read_bytes(),
        )
    except (OSError, ValueError) as error:
        return f"index.json signature: {error}"
    return None


def check(folder: Path = OUT) -> list[str]:
    problems: list[str] = []
    if problem := signature_problem(folder):
        problems.append(problem)
    index = json.loads((folder / "index.json").read_text("utf-8"))
    if {entry["id"] for entry in index} != {path.stem for path in folder.glob("*.txt")}:
        problems.append("index.json and the .txt files do not match")
    for entry in index:
        path = folder / f"{entry['id']}.txt"
        if not path.exists():
            continue  # reported above
        data = path.read_bytes()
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
    if "--verify-sources" in sys.argv[1:]:
        with ThreadPoolExecutor(max_workers=6) as pool:
            problems = [problem for problem in pool.map(compare, SOURCES) if problem]
        print("\n".join(problems) or "sources OK")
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
    if signature_problem():
        print(
            "\nindex.json needs a new signature:\n"
            f"gpg --yes --armor --detach-sign -u {SIGNING_KEY} web/public/wordlists/index.json"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
