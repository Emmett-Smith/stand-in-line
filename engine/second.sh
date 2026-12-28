#!/bin/bash
# Opens the 2026 days, once, after the predictions in RULES.md and SHOCKWAVE_RULES.md were committed and pushed.
cd "$(dirname "$0")/.."; PY=${PY:-python3}; DAYS="2026-05-15 2026-05-18 2026-06-12"
for d in $DAYS; do ./engine/probe.sh $d 60 0123456789 0 0 -places >/dev/null; ./engine/probe.sh $d >/dev/null; done
$PY study/second.py; rm -rf data/big/2026-??-??
mkdir -p data/big/moves; for d in $DAYS; do echo "$d $(./engine/moves raw/$d data/big/moves/$d.bin)"; done
$PY study/maker/final.py
$PY study/shock/final.py && $PY study/shock/page.py && $PY study/page.py
