#!/bin/bash
# Opens the final days, once, after everything above was committed.
cd "$(dirname "$0")/.."; PY=${PY:-python3}
for d in 2021-07-13 2021-08-13 2025-12-08 2025-12-09; do ./engine/probe.sh $d 60 0123456789 0 0 -places; ./engine/probe.sh $d; done
$PY study/staymodel.py check 2021-07-13,2021-08-13,2025-12-08,2025-12-09 && $PY study/report.py build >/dev/null && $PY study/report.py final && $PY study/final.py
