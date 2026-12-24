"""Build a Zotero extension using only explicitly listed source files."""
import hashlib
import json
from pathlib import Path
import re
import zipfile

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src"


def build(source):
    entries = (ROOT / "scripts/files.txt").read_text(encoding="utf-8").splitlines()
    files = list(source.rglob("*"))
    actual = {p.relative_to(source).as_posix() for p in files if p.is_file()}
    if source.is_symlink() or any(p.is_symlink() for p in files):
        raise SystemExit("Refusing symlinks in src/")
    if len(entries) != len(set(entries)) or set(entries) != actual:
        raise SystemExit(f"Check scripts/files.txt for duplicates or mismatches: {set(entries) ^ actual}")
    license_path = ROOT / "LICENSE"
    if license_path.is_symlink() or not license_path.is_file() or "LICENSE" in entries:
        raise SystemExit("Expected a single LICENSE file in the project root")
    contents = {name: (source / name).read_bytes() for name in entries}
    contents["LICENSE"] = license_path.read_bytes()
    manifest = json.loads((source / "manifest.json").read_text(encoding="utf-8"))
    version = manifest["version"]
    if not re.fullmatch(r"[0-9]+(?:\.[0-9]+){2}", version):
        raise SystemExit("Expected a three-part numeric version")
    out = ROOT / "dist" / f"paperponder-{version}.xpi"
    out.parent.mkdir(exist_ok=True)
    with zipfile.ZipFile(out, "w") as package:
        for name, data in contents.items():
            entry = zipfile.ZipInfo(name, (2026, 12, 23, 0, 0, 0))
            entry.create_system = 3
            package.writestr(entry, data,
                             compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    with zipfile.ZipFile(out) as package:
        if package.testzip() or package.namelist() != list(contents):
            raise SystemExit("Invalid archive")
        for name, data in contents.items():
            if package.read(name) != data:
                raise SystemExit(f"File mismatch: {name}")
    print(hashlib.sha256(out.read_bytes()).hexdigest(), out.relative_to(ROOT))


if __name__ == "__main__":
    build(SRC)
