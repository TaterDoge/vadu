"""Keep notices beside the app without modifying the macOS bundle."""
import os
import subprocess
import sys
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile


def rust_notices(platform):
    # NSH 的打包工作区使用独立的锁文件。包含默认特性依赖，可能多于实际链接的库。
    manifest = Path('.nsh/rust-describe') / f'{platform}-app/Cargo.toml'
    tree = subprocess.check_output([
        'cargo', 'tree', '--manifest-path', str(manifest), '--locked',
        '--edges', 'normal', '--prefix', 'none', '--format', '{p}|{l}',
    ], text=True, encoding='utf-8')
    registry = Path(os.environ.get('CARGO_HOME', Path.home() / '.cargo')) / 'registry/src'
    indexes = sorted(registry.glob('index.crates.io-*'))
    for row in sorted(set(tree.replace(' (*)', '').splitlines())):
        package, license_id = row.split('|', 1)
        if ' (' in package:  # 本地模块及 readmouse 的声明单独提供，避免输出本机路径。
            continue
        name, version = package.split(' v', 1)
        yield f'\n=== {package} | {license_id} ===\nhttps://crates.io/api/v1/crates/{name}/{version}/download\n'
        for index in indexes:
            root = index / f'{name}-{version}'
            if not root.is_dir():
                continue
            for file in sorted(root.iterdir()):
                if file.is_file() and file.name.upper().startswith(('LICENSE', 'LICENCE', 'NOTICE', 'COPYING', 'COPYRIGHT')):
                    yield f'\n{file.name}\n{file.read_text(encoding="utf-8", errors="replace")}\n'
            break


if __name__ == '__main__':
    archive_path = Path(sys.argv[1])
    platform = {
        'vadu-macos-arm64.zip': 'macos',
        'vadu-macos-x86_64.zip': 'macos',
        'vadu-windows-x86_64.zip': 'windows',
    }[archive_path.name]
    notices = ''.join(rust_notices(platform))
    with ZipFile(archive_path, 'a', compression=ZIP_DEFLATED) as archive:
        expected = 'vadu.app/Contents/MacOS/vadu' if platform == 'macos' else 'vadu/vadu.exe'
        archive.getinfo(expected)
        paths = [Path('NOTICE'), *sorted(Path('assets/licenses').glob('*.txt'))]
        if Path('LICENSE').is_file():
            paths.append(Path('LICENSE'))
        if not Path('assets/licenses/readmouse-LICENSE.txt').is_file():
            paths.append(Path('vendor/readmouse/LICENSE'))
        for path in paths:
            archive.write(path, path.as_posix())
        archive.writestr('assets/licenses/Rust-dependencies.txt', notices)
