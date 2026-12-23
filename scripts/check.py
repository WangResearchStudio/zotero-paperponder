"""Run all offline regression checks, then build the package."""
from pathlib import Path
import subprocess
import sys

root = Path(__file__).resolve().parents[1]
sources = sorted((root / "src").rglob("*.js"))
tests = sorted((root / "tests").glob("*.js"))
if not sources or not tests:
    raise SystemExit("Missing source files or tests")
for path in sources:
    subprocess.run(["node", "--check", str(path)], check=True)
for path in tests:
    subprocess.run(["node", str(path)], cwd=root, check=True)
print(f"Passed {len(sources)} syntax checks and {len(tests)} regression suites", flush=True)
subprocess.run([sys.executable, str(root / "scripts/build.py")], check=True)
