#!/bin/bash
# engine/probe.sh DAY [seconds between test orders]
cd "$(dirname "$0")/.."; D=$1; mkdir -p data/big/$D$6; ./engine/sim mid raw/$D/QQQ.bin.gz raw/$D/QQQ.mid
ls raw/$D/*.bin.gz | xargs -n1 basename | sed 's/.bin.gz//' | grep -v QQQ | xargs -P 2 -I{} nice ./engine/sim probe raw/$D/{}.bin.gz raw/$D/QQQ.mid data/big/$D${6}/{} ${2:-60} ${3:-024} ${4:-1} ${5:-5} > data/big/$D$6/log.jsonl
