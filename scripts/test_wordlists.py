#!/usr/bin/env python3
"""Altered word lists must not pass, and a failed rebuild must change nothing.

Offline, works on copies.

    python scripts/test_wordlists.py
"""

from __future__ import annotations

import contextlib
import hashlib
import io
import itertools
import json
import shutil
import sys
import tempfile
import unittest
from dataclasses import replace
from pathlib import Path
from unittest import mock

sys.dont_write_bytecode = True

import build_wordlists as lists  # noqa: E402

BAD_SIGNATURE = "index.json signature: no valid signature from the expected key"


class BundledLists(unittest.TestCase):
    def setUp(self) -> None:
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.folder = Path(temporary.name) / "wordlists"
        shutil.copytree(lists.OUT, self.folder)

    def change_words(self, change) -> None:
        path = self.folder / "en-eff.txt"
        words = path.read_text("utf-8").splitlines()
        change(words)
        path.write_bytes(lists.to_bytes(words))

    def test_untouched(self) -> None:
        self.assertEqual(lists.check(self.folder), [])

    def test_changed_words(self) -> None:
        def swap(words: list[str]) -> None:
            words[0], words[1] = words[1], words[0]

        changes = {
            "changed": lambda words: words.__setitem__(100, "tampered"),
            "swapped": swap,
            "removed": lambda words: words.pop(100),
            "added": lambda words: words.append("tampered"),
        }
        for name, change in changes.items():
            with self.subTest(name):
                shutil.copy(lists.OUT / "en-eff.txt", self.folder)
                self.change_words(change)
                self.assertIn("en-eff: SHA-256 differs", lists.check(self.folder))

    def test_every_list_is_covered(self) -> None:
        for path in sorted(self.folder.glob("*.txt")):
            data = path.read_bytes()
            path.write_bytes(data + "tampered\n".encode())
            with self.subTest(path.stem):
                self.assertIn(f"{path.stem}: SHA-256 differs", lists.check(self.folder))
            path.write_bytes(data)

    def test_removed_file(self) -> None:
        (self.folder / "en-eff.txt").unlink()
        self.assertIn("index.json and the .txt files do not match", lists.check(self.folder))

    def test_changed_word_with_matching_hash(self) -> None:
        self.change_words(lambda words: words.__setitem__(100, "tampered"))
        path = self.folder / "index.json"
        index = json.loads(path.read_text("utf-8"))
        entry = next(entry for entry in index if entry["id"] == "en-eff")
        entry["sha256"] = hashlib.sha256((self.folder / "en-eff.txt").read_bytes()).hexdigest()
        path.write_text(json.dumps(index, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        self.assertEqual(lists.check(self.folder), [BAD_SIGNATURE])

    def test_missing_signature(self) -> None:
        (self.folder / "index.json.asc").unlink()
        self.assertTrue(any("index.json signature" in problem for problem in lists.check(self.folder)))

    def test_other_key(self) -> None:
        shutil.copy(lists.UPSTREAM_KEYS / "la-diceware.asc", self.folder / "signing-key.asc")
        self.assertEqual(lists.check(self.folder), [BAD_SIGNATURE])

    def test_index_mistakes(self) -> None:
        path = self.folder / "index.json"
        original = path.read_text("utf-8")
        for change, problem in (
            ({"words": 5}, "en-eff: 7772 words, index says 5"),
            ({"licence": ""}, "en-eff: licence or attribution missing"),
            ({"attribution": ""}, "en-eff: licence or attribution missing"),
        ):
            index = json.loads(original)
            next(entry for entry in index if entry["id"] == "en-eff").update(change)
            path.write_text(json.dumps(index), encoding="utf-8")
            with self.subTest(change):
                self.assertIn(problem, lists.check(self.folder))

    def test_unclean_words(self) -> None:
        def repeat(words: list[str]) -> None:
            words[1] = words[0].upper()

        changes = {
            "duplicate words": repeat,
            "not clean NFC": lambda words: words.__setitem__(0, "cafe\u0301"),
        }
        for problem, change in changes.items():
            shutil.copy(lists.OUT / "en-eff.txt", self.folder)
            self.change_words(change)
            with self.subTest(problem):
                self.assertIn(f"en-eff: {problem}", lists.check(self.folder))


class Downloads(unittest.TestCase):
    numbers = ["".join(dice) for dice in itertools.product("123456", repeat=5)]
    source = replace(lists.SOURCES[0], order="dice")

    def problem(self, numbers: list[str], **change) -> str | None:
        text = "Header\n" + "".join(f"{number}\tword\n" for number in numbers)
        return lists.order_problem(text, replace(self.source, **change))

    def test_accepts_declared_orders(self) -> None:
        self.assertIsNone(self.problem(self.numbers))
        self.assertIsNone(self.problem([n[::-1] for n in self.numbers], order="reversed"))
        self.assertIsNone(self.problem([], order="none"))
        swapped = self.numbers.copy()
        swapped[10], swapped[11] = swapped[11], swapped[10]
        self.assertIsNone(self.problem(swapped, swapped=(swapped[10], swapped[11])))

    def test_rejects_other_orders(self) -> None:
        n = self.numbers
        cases = {
            "swapped": [n[1], n[0], *n[2:]],
            "gap": n[:50] + n[51:],
            "first missing": n[1:],
            "last missing": n[:-1],
            "repeated": n[:50] + [n[49]] + n[50:],
            "extra": [*n, "11111"],
            "reversed": [number[::-1] for number in n],
            "no numbers": [],
        }
        for name, numbers in cases.items():
            with self.subTest(name):
                self.assertIn("out of order", self.problem(numbers) or "")
        self.assertIn("out of order", self.problem(n, order="none") or "")

    def test_changed_download(self) -> None:
        raw = "".join(f"{number}\tword\n" for number in self.numbers).encode()
        source = replace(self.source, sha256=hashlib.sha256(raw).hexdigest())
        self.assertEqual(lists.verify_source(source, raw), raw.decode())
        with self.assertRaisesRegex(ValueError, "download has SHA-256"):
            lists.verify_source(source, raw.replace(b"word", b"ward", 1))

    def test_every_source_is_pinned(self) -> None:
        for source in lists.SOURCES:
            with self.subTest(source.id):
                self.assertRegex(source.sha256, r"^[0-9a-f]{64}$")

    def test_cleaning(self) -> None:
        text = "\ufeffHäuser 123\n\nhäuser\naa\nслово\nd'eau\ntwo-part\nCafe\u0301\nstraße\nSTRASSE\n"
        self.assertEqual(lists.clean(text, self.source), ["häuser", "café", "straße"])

    def test_letters_of_other_scripts(self) -> None:
        self.assertTrue(lists.is_word("ラーメン", "KATAKANA"))
        self.assertTrue(lists.is_word("हिन्दी", "DEVANAGARI"))
        self.assertFalse(lists.is_word("ラーメン", "HIRAGANA"))

    def test_retries(self) -> None:
        down = OSError("down")
        with mock.patch("urllib.request.urlopen", side_effect=[down, down, io.BytesIO(b"ok")]):
            self.assertEqual(lists.fetch(self.source), b"ok")
        with mock.patch("urllib.request.urlopen", side_effect=[down] * 3) as urlopen:
            self.assertRaises(OSError, lists.fetch, self.source)
        self.assertEqual(urlopen.call_count, 3)

    def test_upstream_signature_is_required(self) -> None:
        latin = next(source for source in lists.SOURCES if source.signed_by)
        raw = b"11111\tword\n"
        source = replace(latin, sha256=hashlib.sha256(raw).hexdigest())
        with self.assertRaisesRegex(ValueError, "no valid signature"):
            lists.verify_source(source, raw)
        with self.assertRaisesRegex(ValueError, "no PGP public key"):
            lists.dearmor("not a key")


class Rebuild(unittest.TestCase):
    """The command line, with small invented lists instead of downloads."""

    def setUp(self) -> None:
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.folder = Path(temporary.name) / "wordlists"
        self.downloads: dict[str, bytes] = {}
        self.sources = [self.make("xx-small", 1296), self.make("xx-large", 1300), self.make("aa", 1296)]
        self.signature_problem = mock.Mock(return_value=None)
        for name, value in {
            "OUT": self.folder,
            "SOURCES": self.sources,
            "fetch": lambda source: self.downloads[source.id],
            "signature_problem": self.signature_problem,
        }.items():
            patch = mock.patch.object(lists, name, value)
            patch.start()
            self.addCleanup(patch.stop)

    def make(self, name: str, count: int) -> lists.Source:
        letters = itertools.islice(itertools.product("abcdefghijkl", repeat=3), count)
        raw = lists.to_bytes(["".join(word) for word in letters])
        self.downloads[name] = raw
        return replace(
            lists.SOURCES[0],
            **{"id": name, "script": "LATIN", "order": "none", "swapped": None, "signed_by": ""},
            sha256=hashlib.sha256(raw).hexdigest(),
        )

    def run_main(self, *arguments: str) -> tuple[int, str]:
        output = io.StringIO()
        with mock.patch.object(sys, "argv", ["", *arguments]), contextlib.redirect_stdout(output):
            return lists.main(), output.getvalue()

    def files(self) -> dict[str, bytes]:
        return {path.name: path.read_bytes() for path in self.folder.iterdir()}

    def test_rebuild(self) -> None:
        code, output = self.run_main()
        self.assertEqual(code, 0)
        self.assertNotIn("needs a new signature", output)
        index = json.loads((self.folder / "index.json").read_text("utf-8"))
        self.assertEqual([entry["id"] for entry in index], ["aa", "xx-large", "xx-small"])
        self.assertEqual([entry["words"] for entry in index], [1296, 1300, 1296])
        self.assertEqual(lists.check(self.folder), [])

    def test_rebuild_asks_for_a_signature(self) -> None:
        self.signature_problem.return_value = BAD_SIGNATURE
        code, output = self.run_main()
        self.assertEqual(code, 0)
        self.assertIn(f"--detach-sign -u {lists.SIGNING_KEY}", output)

    def test_failed_source_changes_nothing(self) -> None:
        self.run_main()
        before = self.files()
        self.downloads["aa"] += b"tampered\n"
        self.sources.append(self.make("xx-short", 1295))
        code, output = self.run_main()
        self.assertEqual(code, 1)
        self.assertIn("NOT WRITTEN", output)
        self.assertIn("aa: download has SHA-256", output)
        self.assertIn("xx-short: only 1295 usable words", output)
        self.assertEqual(self.files(), before)

    def test_verify_sources(self) -> None:
        self.run_main()
        self.assertEqual(self.run_main("--verify-sources"), (0, "sources OK\n"))
        (self.folder / "aa.txt").write_bytes(b"tampered\n")
        self.downloads["xx-large"] = b"changed"
        before = self.files()
        code, output = self.run_main("--verify-sources")
        self.assertEqual(code, 1)
        self.assertIn("aa: bundled file differs from its source", output)
        self.assertIn("xx-large: download has SHA-256", output)
        self.assertEqual(self.files(), before)

    def test_check(self) -> None:
        with mock.patch.object(lists, "check", return_value=[]):
            self.assertEqual(self.run_main("--check"), (0, "word lists OK\n"))
        with mock.patch.object(lists, "check", return_value=["aa: SHA-256 differs"]):
            self.assertEqual(self.run_main("--check"), (1, "aa: SHA-256 differs\n"))


if __name__ == "__main__":
    unittest.main()
