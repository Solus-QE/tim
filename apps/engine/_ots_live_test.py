"""Throwaway: prove the real OpenTimestamps anchoring path works against live
Bitcoin calendar servers. Not a committed test — deleted after the run."""
import os
os.environ["OTS_ANCHORING_ENABLED"] = "true"

import hashlib
from engine.config import get_settings
get_settings.cache_clear()  # drop any cached settings so the env flip takes
from engine.verification import anchor as A

root = hashlib.sha256(b"tim-live-ots-smoke-test").hexdigest()
print("root:", root)
print("anchoring_enabled:", get_settings().ots_anchoring_enabled)

proof = A.anchor_root(root)
print("proof_b64 length:", len(proof.proof_b64))
print("confirmed:", proof.confirmed)

info = A.inspect_proof(proof)
print("commits_to_root:", info.commits_to_root)
print("status:", info.status)
print("pending_calendars:", info.pending_calendars)

print("verify_proof (local):", A.verify_proof(proof))

# Round-trip a stub for comparison sanity.
get_settings.cache_clear()
os.environ["OTS_ANCHORING_ENABLED"] = "false"
stub = A.anchor_root(root)
print("stub status:", A.inspect_proof(stub).status)
