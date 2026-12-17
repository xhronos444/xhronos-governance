"""Run via python3 -I with XIP_DIR pointing at experiments/identity."""
import hashlib
import json
import os
from pathlib import Path
import sys
from types import ModuleType

# Load the exact reviewed sources, never test signing keys or cached bytecode.
base = Path(os.environ["XIP_DIR"])
for name, digest in [
    ("core", "ece7cba18525315204900ba1ca172cc04fdaecfb806379a362e2d61c4da8e58d"),
    ("gateway", "30dc070ef23fcc5a63503f62af1fd1f4ef99b540f34d7bb515d58044194052aa"),
]:
    source = (base / (name + ".py")).read_bytes()
    if hashlib.sha256(source).hexdigest() != digest:
        raise RuntimeError("Unexpected XIP revision")
    module = sys.modules[name] = ModuleType(name)
    exec(compile(source, name, "exec"), module.__dict__)

from gateway import Gateway
data = json.load(sys.stdin)
records = [(bytes.fromhex(b), bytes.fromhex(s)) for b, s in data["records"]]
review = Gateway(bytes.fromhex(data["anchor"])).review(data["model"], data["raw"], records)
print(json.dumps(vars(review) if review else None))
