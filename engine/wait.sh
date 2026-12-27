#!/bin/bash
# waits until all ten days are on disk, or the download has stopped
cd "$(dirname "$0")/.."; until [ "$(ls raw/*/ok 2>/dev/null | wc -l)" -ge ${1:-10} ] || ! pgrep -f engine/all.sh >/dev/null; do sleep 5; done; cat raw/all.log
