from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
import hashlib, os
root = Path(os.environ.get("PAPER_MODELS") or Path(__file__).parent / "models")
bad = []
for line in Path(__file__).with_name("models.sha256").read_text().splitlines():
    expected, name = line.split("  ", 1)
    if not (root / name).is_file():
        print("Missing", name)
        bad.append(name)
        continue
    with (root / name).open("rb") as f:
        ok = hashlib.file_digest(f, "sha256").hexdigest().upper() == expected
    print("OK" if ok else "Mismatch", name)
    if not ok:
        bad.append(name)
if bad:
    raise SystemExit(1)
import scan  # Load OCR after verifying all files
