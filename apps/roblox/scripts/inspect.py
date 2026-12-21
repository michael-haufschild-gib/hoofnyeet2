"""Validate every serialized Script, LocalScript and ModuleScript before accepting a local place."""
import hashlib
import json
from pathlib import Path
import sys
import xml.etree.ElementTree as ET

if not __debug__:
    raise SystemExit("XML validation requires Python assertions")
place = Path(sys.argv[1])
report = json.loads(Path(sys.argv[2]).read_text(encoding="utf-8"))


def sha(data):
    return hashlib.sha256(data).hexdigest()


manifest = {row["file"]:row for row in report["scripts"]}
assert len(manifest) == len(report["scripts"])
actual = set()
counts = {}
suffix = {"ModuleScript":".luau","LocalScript":".client.luau","Script":".server.luau"}
services = {"ReplicatedFirst","ReplicatedStorage","ServerScriptService","ServerStorage"}

def visit(item,prefix):
    cls = item.get("class")
    name = item.find("./Properties/string[@name='Name']").text
    assert name and "/" not in name
    key = prefix + name
    counts[cls] = counts.get(cls,0) + 1
    if not prefix:
        assert cls == name and name in services, (cls,name)
    if cls in suffix:
        path = key + suffix[cls]
        assert path in manifest and path not in actual, path
        assert not item.findall("Item")
        sources = item.findall("./Properties/*[@name='Source']")
        assert len(sources) == 1
        source = sources[0].text.encode()
        assert sha(source) == manifest[path]["digest"], path
        assert len(source) == manifest[path]["length"] < 180000
        actual.add(path)
        if cls != "ModuleScript":
            assert source.splitlines()[:2] == [
                b'local runtime=game:GetService("RunService")',
                b'if not runtime:IsStudio() then return end',
            ]
            assert item.findtext("./Properties/bool[@name='Disabled']", "false") == "false"
    else:
        assert cls == "Folder" or cls in services, (cls,name)
    for child in item.findall("Item"):
        visit(child, key + "/")

tree = ET.parse(place)
assert tree.getroot().tag == "roblox"
for entry in tree.findall("Item"):
    visit(entry,"")
assert actual == set(manifest)
assert counts["LocalScript"] == 1 and counts["Script"] == 1
assert all(counts[service] == 1 for service in services)

print(json.dumps({"counts": counts, "exactSources": len(actual)}))
