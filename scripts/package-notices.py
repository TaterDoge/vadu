"""Bundle notices with the desktop application."""
import json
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


def platform_of(target):
    if target.suffix == '.app':
        return 'macos'
    if target.suffix == '.zip':
        return 'windows'
    if target.is_dir() and (target / 'nsh/app.json').is_file():
        return 'linux'
    raise ValueError(f'不支持的发布包：{target}')


def add_notices(target):
    platform = platform_of(target)
    notices = ''.join(rust_notices(platform))
    files = [Path('LICENSE'), Path('NOTICE'), *sorted(Path('assets/licenses').glob('*.txt'))]
    inventory = 'assets/licenses/Rust-dependencies.txt'
    if platform in ('macos', 'linux'):
        resources = target / 'Contents/Resources' if platform == 'macos' else target
        (resources / 'assets/licenses').mkdir(parents=True, exist_ok=True)
        for path in files:
            (resources / path).write_bytes(path.read_bytes())
        (resources / inventory).write_text(notices, encoding='utf-8')
    else:
        name = json.loads(Path('nsh.json').read_text(encoding='utf-8'))['name']
        with ZipFile(target, 'a', compression=ZIP_DEFLATED) as archive:
            archive.getinfo(f'{name}/{name}.exe')
            # 更新包只能有一个顶层目录；许可声明放进应用目录内。
            for path in files:
                archive.write(path, f'{name}/{path.as_posix()}')
            archive.writestr(f'{name}/{inventory}', notices)


if __name__ == '__main__':
    add_notices(Path(sys.argv[1]))
