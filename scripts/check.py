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

# Check the actual localized package as well as the original sources.
import json
import tempfile
from zipfile import ZipFile

version = json.loads((root / 'src/manifest.json').read_text('utf8'))['version']
with tempfile.TemporaryDirectory() as temp:
    with ZipFile(root / 'dist' / f'paper-lens-{version}-en-US.xpi') as package:
        package.extractall(temp)
    for path in Path(temp).rglob('*.js'):
        subprocess.run(['node', '--check', str(path)], check=True)
    subprocess.run(['node', str(root / 'tests/home-and-credentials.js'),
                    str(Path(temp) / 'content')], check=True)
