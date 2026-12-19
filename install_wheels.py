import json, sys, runpy
from pathlib import Path
files = [str(Path(".runtime/cache") / w["name"]) for w in json.loads(Path("wheels.json").read_text())]
sys.path.insert(0, next(x for x in files if Path(x).name.startswith("pip-")))
files.remove(sys.path[0])
sys.argv = ["pip", "install", "--disable-pip-version-check", "--no-compile", "--no-index", "--no-deps", "--no-warn-script-location", "--upgrade", "--target", ".runtime/python/Lib/site-packages", *files]
runpy.run_module("pip", run_name="__main__")
