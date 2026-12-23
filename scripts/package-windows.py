import json
import shutil
import struct
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile


def executable_arch(stream):
    # 读取 ZIP 内实际程序的 PE/COFF Machine 字段，避免仿真环境误报架构。
    header = stream.read(64)
    if len(header) != 64 or header[:2] != b'MZ':
        raise RuntimeError('Windows 程序缺少 DOS 文件头')
    offset = struct.unpack_from('<I', header, 60)[0]
    stream.seek(offset)
    pe = stream.read(6)
    if len(pe) != 6 or pe[:4] != b'PE\0\0':
        raise RuntimeError('Windows 程序缺少 PE 文件头')
    machine = struct.unpack_from('<H', pe, 4)[0]
    arch = {0x8664: 'x86_64', 0xAA64: 'aarch64'}.get(machine)
    if not arch:
        raise RuntimeError(f'不支持的 Windows 程序架构：{machine:#x}')
    return arch


def update_archive_name(name, version, arch):
    return f'{name}-{version}-windows-{arch}.zip'


def build_archive(stage, name):
    archive = stage / f'{name}.zip'
    archive.unlink(missing_ok=True)
    shutil.make_archive(str(stage / name), 'zip', stage, name)
    return archive


def validate_archive(archive, name, version, schemes, icon, updater):
    with ZipFile(archive) as package:
        names = package.namelist()
        if len(names) != len(set(names)):
            raise RuntimeError('Windows ZIP 包含重复条目')
        # nsh/updater 解包后只接受一个顶层目录；许可声明也必须在应用目录内。
        top_level = {entry.split('/', 1)[0] for entry in names if entry}
        if top_level != {name}:
            raise RuntimeError(
                f'Windows ZIP 顶层目录必须只有 {name}：{sorted(top_level)}',
            )
        metadata = json.loads(package.read(f'{name}/nsh/app.json'))
        if metadata.get('schemes') != schemes:
            raise RuntimeError('Windows ZIP 的协议注册项与 nsh.json 不一致')
        if metadata.get('version') != version:
            raise RuntimeError('Windows ZIP 的版本与 nsh.json 不一致')
        packaged_updater = json.loads(
            package.read(f'{name}/nsh/assets/nsh-updater.json'),
        )
        for key, value in updater.items():
            if packaged_updater.get(key) != value:
                raise RuntimeError(f'Windows ZIP 的 nsh-updater.json 字段 {key} 不一致')
        required = [
            f'{name}/{name}.exe',
            f'{name}/nsh/app.json',
            f'{name}/nsh/assets/nsh-updater.json',
            f'{name}/nsh/bundle.nshc',
            f'{name}/LICENSE',
            f'{name}/NOTICE',
            f'{name}/assets/licenses/Rust-dependencies.txt',
        ]
        if icon:
            required.append(f'{name}/nsh/icon.ico')
        for path in required:
            if path not in names or not package.getinfo(path).file_size:
                raise RuntimeError(f'Windows ZIP 缺少或包含空文件：{path}')

        with package.open(f'{name}/{name}.exe') as stream:
            return executable_arch(stream)


def main():
    project = Path(__file__).resolve().parents[1]
    config = json.loads((project / 'nsh.json').read_text(encoding='utf-8'))
    name = config['name']
    version = config['version']
    schemes = config['schemes']
    icon = bool(config.get('icon'))
    out = project / '.nsh' / 'out'
    out.mkdir(parents=True, exist_ok=True)

    with TemporaryDirectory(prefix='vadu-windows-', dir=out) as directory:
        stage = Path(directory)
        subprocess.run(
            ['nsh', 'package', '--target', 'windows', '--out', str(stage)],
            cwd=project,
            check=True,
        )
        manifest = stage / name / 'nsh' / 'app.json'
        metadata = json.loads(manifest.read_text(encoding='utf-8'))

        # shortcut: NSH 0.8.1 漏写 Windows 包的 schemes，上游打包器修复后可移除。
        if metadata.get('schemes') != schemes:
            metadata['schemes'] = schemes
            metadata['version'] = version
            manifest.write_text(json.dumps(metadata, ensure_ascii=False), encoding='utf-8')
        archive = build_archive(stage, name)

        # 最终 ZIP 先修正协议注册项，再写入许可声明，NSH 更新包与手动下载使用同一份文件。
        subprocess.run(
            [sys.executable, project / 'scripts/package-notices.py', archive],
            cwd=project,
            check=True,
        )
        arch = validate_archive(
            archive, name, version, schemes, icon, {
                'id': config['id'],
                'version': version,
                'build': config.get('build', 1),
                'github': config['updater']['github'],
                'publicKey': config['updater']['publicKey'],
            },
        )

        manual = out / f'{name}-windows-{arch}.zip'
        archive.replace(manual)
        update = out / update_archive_name(name, version, arch)
        shutil.copy2(manual, update)
        print(f'Windows ZIP: {manual}')
        print(f'Windows update ZIP: {update}')


if __name__ == '__main__':
    main()
