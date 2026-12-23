# Make a custom word list

This guide is based on [A Diceware Kit for Other Languages](https://theworld.com/%7Ereinhold/dicewarekit.html) by Arnold G. Reinhold, and uses its file [`dicewarekit.txt`](https://raw.githubusercontent.com/agreinhold/Diceware-word-lists/refs/heads/master/dicewarekit.txt). The steps are adapted to this app.

You need your own words in a text file, one per line. This guide does not cover how to find or choose them.

## Lists that already exist

Before you make a list, check whether your language already has one. Arnold Reinhold's [Diceware-word-lists](https://github.com/agreinhold/Diceware-word-lists) has lists for languages this app doesn't include, such as Danish, Dutch, Estonian, Finnish, Polish, Russian, Swedish and Turkish.

Those lists are not distributed with this app because no licence is stated for them. You can still download one yourself and [import it](#import-it). Use a plain-text version with one word per line, and save it as UTF-8 if it isn't already (the Dutch file isn't). The PDF and HTML files don't work.

## What the kit adds

A Diceware list has 7,776 different entries, one for each result of five dice. The words themselves don't matter for security, as long as they are all different. Short words help people accept a passphrase with enough words in it.

The kit has 991 short entries, all of 4 characters or less, to combine with your words:

- single letters and every pair of letters (`a`, `ab`)
- each letter repeated three and four times (`aaa`, `aaaa`)
- numbers (`42`, `1000`)
- simple symbols (`!`, `$$`)

This app imports only the entries made of letters. It keeps 751 of them and skips the numbers and symbols.

## How many words you need

| Your list | Your own words | Words in the app | Bits per word |
|---|---|---|---|
| Kit letters and your words | 7,025 | 7,776 | 12.92 |
| Whole kit and your words, 7,776 entries as on the original page | 6,785 | 7,536 | 12.88 |

Count only words that are not already in the kit. Both lists work in the app and with real dice.

## Steps

1. Download `dicewarekit.txt`.
2. Open a spreadsheet and format the first column as text, so that it doesn't change entries such as `=`.
3. Paste the kit into that column. For the first kind of list, delete the numbers and symbols.
4. Paste your words below the kit, in the same column.
5. Sort the column and remove duplicates. `Word` and `word` count as the same word.
6. Remove some of your longest words until the list has exactly 7,776 entries.
7. Save the column as plain text, encoded as UTF-8, with one entry per line and a name ending in `.txt`.

## Dice numbers

The app doesn't need them. To use the list with real dice, put a number from `11111` to `66666` before each entry, using only the digits 1 to 6. You can copy the number column from an existing list, such as the [original Diceware list](https://raw.githubusercontent.com/agreinhold/Diceware-word-lists/refs/heads/master/diceware.wordlist.asc). The app accepts both forms:

```
word
11111 word
```

The EFF explains [how to make a passphrase with dice](https://www.eff.org/dice), step by step.

## Import it

On the Word lists page, choose "Import a .txt list". The file name becomes the name of the list.

- The file must be UTF-8 text, up to 5 MB.
- The app changes capitals to lower case and skips duplicates, lines starting with `#` and entries that contain anything other than letters.
- It shows how many words it imported. Compare that number with the table above.
- It warns you if the list has fewer than 1,296 words.
- The list stays in that browser. Keep the file to import it in another one.
