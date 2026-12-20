"""Keep notices beside the app without modifying the macOS bundle."""
from pathlib import Path
from sys import argv
from zipfile import ZipFile, ZIP_DEFLATED

with ZipFile(argv[1], 'a', compression=ZIP_DEFLATED) as archive:
    for path in [Path('LICENSE'), Path('NOTICE'), *sorted(Path('assets/licenses').glob('*.txt'))]:
        archive.write(path, path.as_posix())
