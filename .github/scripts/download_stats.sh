#!/usr/bin/env bash
# Adds today's download counts of each image to a CSV: date,image,downloads.
# The add-on is also in alexbelgium/hassio-addons, with one image per architecture.
# GitHub has no API for these counts, so they come from the public package pages.
# If a count is missing, the CSV stays as it was.
#
# Usage: download_stats.sh <downloads.csv>
set -euo pipefail

csv="${1:?usage: download_stats.sh <downloads.csv>}"
pages="${PAGES:-https://github.com}"
today="${TODAY:-$(date -u +%F)}"

rows=""
for path in \
  ToledoEM/polyglota-correct-horse/pkgs/container/polyglota-correct-horse \
  ToledoEM/polyglota-correct-horse/pkgs/container/polyglota-correct-horse-addon \
  alexbelgium/hassio-addons/pkgs/container/polyglota_correct_horse-amd64 \
  alexbelgium/hassio-addons/pkgs/container/polyglota_correct_horse-aarch64; do
  image="${path##*/}"
  page=$(curl -sSfL --retry 3 "$pages/$path")
  count=$(tr '\n' ' ' <<< "$page" \
    | sed -nE 's/.*Total downloads<\/span> *<h3 title="([0-9,]+)".*/\1/p' | tr -d ,)
  if [ -z "$count" ]; then
    echo "::error::no download count on the page of $image" >&2
    exit 1
  fi
  rows+="$today,$image,$count"$'\n'
done

# The add-on image here covers both architectures under one name. Each release page
# names the digest of each architecture, and the untagged list has their counts.
# Do not ask the registry instead: GitHub counts each manifest request as a download.
# These two rows are part of the polyglota-correct-horse-addon count, not extra.
addon="$pages/ToledoEM/polyglota-correct-horse/pkgs/container/polyglota-correct-horse-addon"

# Prints all pages of the tagged or untagged version list.
versions() {
  local number=1 page
  while :; do
    page=$(curl -sSfL --retry 3 "$addon/versions?filters%5Bversion_type%5D=$1&page=$number")
    grep -q 'Version downloads' <<< "$page" || break
    printf '%s\n' "$page"
    number=$((number + 1))
  done
}

tagged=$(versions tagged)
untagged=$(versions untagged)
counts=$(tr '\n' ' ' <<< "$untagged" | sed -E 's/<[^>]*>/ /g; s/ +/ /g' \
  | grep -oE 'sha256:[0-9a-f]{64}|[0-9,]+ Version downloads' \
  | sed 's/ Version downloads//' | tr -d , | paste -d ' ' - -)
# Tags like sha256-... are signatures, not releases.
releases=$(grep -oE 'polyglota-correct-horse-addon/[0-9]+\?tag=[^"]+' <<< "$tagged" \
  | grep -v 'tag=sha256-' | sed -E 's/.*\/([0-9]+)\?.*/\1/' | sort -u)
digests=""
for release in $releases; do
  page=$(curl -sSfL --retry 3 "$addon/$release")
  digests+=$(grep -oE 'linux/(amd64|arm64)|value="docker pull [^":]*:[^"@]*@sha256:[0-9a-f]{64}' <<< "$page" \
    | sed 's/.*@//' | paste -d ' ' - -)$'\n'
done
for arch in amd64 arm64; do
  count=$(awk -v arch="linux/$arch" '
    NR == FNR { if ($1 == arch) wanted[$2]; next }
    $1 in wanted { sum += $2; found = 1 }
    END { if (found) print sum }' <(printf '%s' "$digests") <(printf '%s\n' "$counts"))
  if [ -z "$count" ]; then
    echo "::error::no $arch count for polyglota-correct-horse-addon" >&2
    exit 1
  fi
  rows+="$today,polyglota-correct-horse-addon-${arch/arm64/aarch64},$count"$'\n'
done

new=$(mktemp)
echo "date,image,downloads" > "$new"
# Keep the older rows. A second run on one day replaces the first.
if [ -f "$csv" ]; then
  awk -F, -v today="$today" 'NR > 1 && $1 != today' "$csv" >> "$new"
fi
printf '%s' "$rows" >> "$new"
cat "$new" > "$csv"
printf '%s' "$rows"
