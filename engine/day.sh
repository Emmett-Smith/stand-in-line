#!/bin/bash
# engine/day.sh LABEL URL   -> raw/LABEL/*.bin.gz
set -o pipefail; cd "$(dirname "$0")/.."
SYMS="INTC MU AMD CSCO CMCSA F BAC T PFE C WFC KO VZ HPQ ORCL FCX UBER SNAP AAL KHC CSX GE WBD SOFI PLTR NVDA AAPL QQQ"
[ -f raw/$1/ok ] && exit 0
mkdir -p raw/$1; python3 engine/fetch.py "$2" ${3:-10} 2>raw/$1/net.log | gzip -dc | nice ./engine/extract raw/$1 $SYMS 2>raw/$1/log.txt && touch raw/$1/ok
tail -3 raw/$1/log.txt
