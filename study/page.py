"""Gathers the saved results into web/results.js for the page."""

import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = {}
for w in ("build", "final", "model", "leave", "late", "second", "maker"):
    p = f"{ROOT}/data/results_{w}.json"
    if os.path.exists(p):
        out[w] = json.load(open(p))
open(f"{ROOT}/web/results.js", "w").write("const RESULTS=" + json.dumps(out, separators=(",", ":")) + ";\n")
print("web/results.js holds", ", ".join(out))
