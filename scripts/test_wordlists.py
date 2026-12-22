#!/usr/bin/env python3
"""Altered word lists must not pass. Offline, works on copies.

    python scripts/test_wordlists.py
"""

from __future__ import annotations

import hashlib
import itertools
import json
import shutil
import sys
import tempfile
import unittest
from dataclasses import replace
from pathlib import Path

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

    def test_rtf_header_does_not_hide_the_first_row(self) -> None:
        rtf = r"{\rtf1 Calibri;\trowd 11111\cell \uc0\u1488 \u1489 \cell \row \trowd 11112\cell \u1489 \cell \row }"
        rows = [line.split() for line in lists.rtf_to_text(rtf).splitlines() if line.strip()]
        self.assertEqual(rows, [["11111", "אב"], ["11112", "ב"]])


if __name__ == "__main__":
    unittest.main()
