#!/bin/bash
# The three 2026 days, one at a time.
cd "$(dirname "$0")/.."; B="https://emi.nasdaq.com/ITCH/Nasdaq%20ITCH"
while read l f; do ./engine/day.sh $l "$B/$f" 10 || { rm -f raw/$l/ok; ./engine/day.sh $l "$B/$f" 8; }; echo "$l done $(date +%H:%M)"; done <<L
2026-05-15 itch50_05_15.gz
2026-05-18 itch50_05_18.gz
2026-06-12 S061226-v50.txt.gz
L
