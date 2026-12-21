"""Package only the Raman course fixtures. No virtualenv, results or host config."""
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import re
import sys
from zipfile import ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
ARCHIVE = ROOT / "site/tools/byom.zip"
LABS = ROOT / "site/labs.js"
FILES = [
    ".gitignore", "README.md", "catalog.json", "request.json", "worker.py",
    "test_worker.py", "replicas.py", "probe.py", "stream_probe.py",
    "planner/go.mod", "planner/plan.go", "planner/plan_test.go",
]


def content(name):
    source = ROOT / "site/tools" if name == "stream_probe.py" else ROOT / "raman-starter"
    return (source / name).read_bytes()


def package():
    # Store without zlib so the same sources yield the same digest across platforms.
    data = BytesIO()
    with ZipFile(data, "w") as archive:
        for name in FILES:
            info = ZipInfo(name, (2026, 12, 21, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, content(name))
    payload = data.getvalue()
    digest = sha256(payload).hexdigest()
    labs = LABS.read_text(encoding="utf-8")
    updated, count = re.subn(r"[0-9a-f]{64}  starter\.zip", digest + "  starter.zip", labs)
    if count != 1:
        raise SystemExit("Expected one checksum in the Raman setup instructions.")
    if "--check" in sys.argv:
        if payload != ARCHIVE.read_bytes() or updated != labs:
            raise SystemExit("Run python3 -IB scripts/package_raman.py to rebuild the course starter.")
    else:
        ARCHIVE.write_bytes(payload)
        LABS.write_text(updated, encoding="utf-8")
    print(digest)


if __name__ == "__main__":
    package()
