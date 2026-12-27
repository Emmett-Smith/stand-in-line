#!/bin/bash
cd "$(dirname "$0")/.."; B="https://emi.nasdaq.com/ITCH/Nasdaq%20ITCH"
while read l f; do ./engine/day.sh $l "$B/$f" 10 || { rm -f raw/$l/ok; ./engine/day.sh $l "$B/$f" 8; }; echo "$l done $(date +%H:%M)"; done <<L
2019-12-30 12302019.NASDAQ_ITCH50.gz
2019-07-30 07302019.NASDAQ_ITCH50.gz
2019-10-30 10302019.NASDAQ_ITCH50.gz
2019-10-18 S101819-v50.txt.gz
2019-08-30 08302019.NASDAQ_ITCH50.gz
2019-01-30 01302019.NASDAQ_ITCH50.gz
2021-08-13 S081321-v50.txt.gz
2025-12-09 S120925-v50.txt.gz
2021-07-13 S071321-v50.txt.gz
2025-12-08 S120825-v50.txt.gz
L
