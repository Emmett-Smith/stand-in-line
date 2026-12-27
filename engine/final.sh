#!/bin/bash
# Opens the final days, once, after everything above was committed.
cd "$(dirname "$0")/.."; PY=${PY:-python3}
# light on memory and disk: one job at a time, every 60 seconds as RULES.md says, states deleted after use
for d in 2021-07-13 2021-08-13 2025-12-08 2025-12-09; do ./engine/probe.sh $d 60 0123456789 0 0 -places >/dev/null; ./engine/probe.sh $d >/dev/null; done
$PY study/staymodel.py check 2021-07-13,2021-08-13,2025-12-08,2025-12-09 && $PY study/report.py build >/dev/null && $PY study/report.py final
for d in 2019-01-30 2019-07-30 2019-08-30 2019-10-18 2019-10-30 2019-12-30; do ./engine/probe.sh $d >/dev/null; done; $PY study/final.py; rm -rf data/big/20??-??-??
