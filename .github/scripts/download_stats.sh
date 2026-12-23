#!/usr/bin/env bash
# Adds today's download counts of both images to a CSV: date,image,downloads.
# GitHub has no API for these counts, so they come from the public package pages.
# If a count is missing, the CSV stays as it was.
#
# Usage: download_stats.sh <downloads.csv>
set -euo pipefail

csv="${1:?usage: download_stats.sh <downloads.csv>}"
pages="${PAGES:-https://github.com/ToledoEM/polyglota-correct-horse/pkgs/container}"
today="${TODAY:-$(date -u +%F)}"

rows=""
for image in polyglota-correct-horse polyglota-correct-horse-addon; do
  page=$(curl -sSfL --retry 3 "$pages/$image")
  count=$(tr '\n' ' ' <<< "$page" \
    | sed -nE 's/.*Total downloads<\/span> *<h3 title="([0-9,]+)".*/\1/p' | tr -d ,)
  if [ -z "$count" ]; then
    echo "::error::no download count on the page of $image" >&2
    exit 1
  fi
  rows+="$today,$image,$count"$'\n'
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
