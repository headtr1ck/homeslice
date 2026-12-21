#!/usr/bin/env bash
# The Python test environment (.venv): Home Assistant's test plugin and frontend, then the
# requirements of Home Assistant's bluetooth component at the versions its manifest pins.
# Home Assistant installs an integration's requirements when it loads it, so nothing else
# holds them back: the test plugin patches `habluetooth`, and a newer major release of it
# (10.0 dropped `recover_adapter`) breaks every test. Used by CI, the issue runner and setup.
# Usage: scripts/python-env.sh   (needs uv)
set -euo pipefail
cd "$(dirname "$0")/.."

[ -x .venv/bin/python ] || uv venv -q .venv --python 3.14
uv pip install -q --python .venv/bin/python pytest-homeassistant-custom-component home-assistant-frontend
# the manifest is read as a file: importing the component would import the wrong habluetooth
.venv/bin/python - <<'EOF' > .venv/bluetooth-requirements.txt
import importlib.util, json, pathlib
ha = pathlib.Path(importlib.util.find_spec("homeassistant").submodule_search_locations[0])
print("\n".join(json.loads((ha / "components/bluetooth/manifest.json").read_text())["requirements"]))
EOF
uv pip install -q --python .venv/bin/python -r .venv/bluetooth-requirements.txt
