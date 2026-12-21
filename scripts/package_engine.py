"""Build or check the deterministic, flat student archive without local artifacts."""
import hashlib
import io
from pathlib import Path
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[1]
FILES = (".gitignore", "README.md", "REPORT.md", "model.py", "runtime.py", "checkpoint.py",
         "check.py", "generate.py", "bench.py", "summarize.py")
archive = ROOT / "capstone/engine-starter.zip"
buffer = io.BytesIO()
with zipfile.ZipFile(buffer, "w") as out:
    for name in FILES:
        data = (ROOT / "capstone" / name).read_bytes()
        if name.endswith(".py"):
            compile(data, name, "exec")
        info = zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0))
        info.create_system = 3
        info.external_attr = 0o100644 << 16
        out.writestr(info, data)
payload = buffer.getvalue()
digest = hashlib.sha256(payload).hexdigest()
if "--check" in sys.argv:
    if archive.read_bytes() != payload or digest not in (ROOT / "capstone/engine.js").read_text():
        raise SystemExit("Rebuild the starter and update the SHA-256 in capstone/engine.js")
else:
    archive.write_bytes(payload)
print(digest)
