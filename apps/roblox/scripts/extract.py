"""Read only the verified, pinned Rojo member into an exclusive temporary file."""
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile
import sys

archive, expected, output, fingerprint = sys.argv[1:]
source = Path(archive).read_bytes()
if sha256(source).hexdigest() != expected:
    raise SystemExit("Rojo archive changed")
with ZipFile(BytesIO(source)) as zipped:
    executable = zipped.read("rojo")
if sha256(executable).hexdigest() != fingerprint:
    raise SystemExit("Unexpected Rojo executable")
with Path(output).open("xb") as file:
    file.write(executable)
Path(output).chmod(0o700)
