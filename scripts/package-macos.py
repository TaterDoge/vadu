"""Build a signed macOS app, a ZIP, a disk image and its update archive."""
import json
import os
import re
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory


PROJECT = Path(__file__).resolve().parents[1]
OUT = PROJECT / '.nsh' / 'out'
APP_RESOURCES = (
    'Launcher.icns',
    'AppIcon.icns',
    'LICENSE',
    'NOTICE',
    'assets/licenses/Rust-dependencies.txt',
    'nsh/assets/nsh-updater.json',
)


def run(*args, **kwargs):
    subprocess.run(args, cwd=PROJECT, check=True, **kwargs)


def update_platform(arch):
    platforms = {'arm64': 'macos-aarch64', 'x86_64': 'macos-x86_64'}
    if arch not in platforms:
        raise ValueError(f'不支持的 macOS 架构：{arch}')
    return platforms[arch]


def update_archive_name(name, version, arch):
    return f'{name}-{version}-{update_platform(arch)}.tar.gz'


def signing_identity(team, release):
    if not team and not release:
        return '-'
    if not re.fullmatch(r'[A-Z0-9]{10}', team):
        raise ValueError('发布构建需要配置 MACOS_TEAM_ID')
    identities = subprocess.check_output(
        ['security', 'find-identity', '-v', '-p', 'codesigning'], text=True,
    )
    matches = re.findall(
        rf'([A-Fa-f0-9]{{40}}) "Developer ID Application: [^"\n]+ \({team}\)"',
        identities,
    )
    if len(matches) != 1:
        raise ValueError(f'需要团队 {team} 的唯一有效 Developer ID Application 证书')
    return matches[0]


def verify_app(app):
    run('codesign', '--verify', '--deep', '--strict', app)
    resources = app / 'Contents/Resources'
    for path in APP_RESOURCES:
        if not (resources / path).stat().st_size:
            raise ValueError(f'应用内资源为空：{path}')


def make_update_archive(app, archive, stage):
    # NSH 在写入 notices 和启动台图标前生成了更新包；这里按同样的 tar
    # 参数重打，确保更新包与最终签名、许可和图标完全一致。
    env = os.environ.copy()
    env['COPYFILE_DISABLE'] = '1'
    run('tar', '-czf', archive, '-C', OUT, app.name, env=env)
    entries = subprocess.check_output(
        ['tar', '-tzf', archive], text=True,
    ).splitlines()
    if any(not (entry == app.name or entry.startswith(f'{app.name}/'))
           for entry in entries):
        raise ValueError('更新包包含应用以外的顶层文件')
    if any(Path(entry).name.startswith('._') for entry in entries):
        raise ValueError('更新包包含 AppleDouble 文件')

    extracted = stage / 'update'
    extracted.mkdir()
    run('tar', '-xzf', archive, '-C', extracted)
    verify_app(extracted / app.name)


def main():
    config = json.loads((PROJECT / 'nsh.json').read_text(encoding='utf-8'))
    name = config['name']
    version = config['version']
    # 只调整本次 macOS 发布构建，沿用 NSH runner 的 LTO、符号和 panic 设置。
    env = os.environ.copy()
    env.setdefault('CARGO_PROFILE_RUNNER_OPT_LEVEL', 'z')
    team = env.get('MACOS_TEAM_ID', '')
    identity = signing_identity(team, env.get('MACOS_RELEASE') == 'true')
    run('nsh', 'package', '--target', 'macos', '--sign', identity, env=env)
    app = OUT / f'{name}.app'
    arch = subprocess.check_output(
        ['lipo', '-archs', app / 'Contents/MacOS' / name], text=True,
    ).strip()
    label = f'{name}-macos-{arch}'
    with TemporaryDirectory(prefix='vadu-macos-', dir=OUT) as directory:
        stage = Path(directory)
        archive = stage / f'{label}.zip'
        image = stage / f'{label}.dmg'
        update = stage / update_archive_name(name, version, arch)
        root = stage / 'volume'
        # 系统静态图标使用白底，保留 NSH 生成的透明 AppIcon.icns 供运行时使用。
        icons = stage / 'Launcher.iconset'
        resources = app / 'Contents/Resources'
        run('swift', 'scripts/macos-launcher-icon.swift', 'assets/icon.png', icons)
        run('iconutil', '-c', 'icns', icons, '-o', resources / 'Launcher.icns')
        run('plutil', '-replace', 'CFBundleIconFile', '-string', 'Launcher', app / 'Contents/Info.plist')
        # 将许可随应用安装，资源变动后重新签名，再生成 ZIP、更新包和 DMG。
        run(sys.executable, 'scripts/package-notices.py', app)
        # 保留系统默认的指定要求，让同一团队和应用 ID 的后续版本沿用权限。
        options = ['--options', 'runtime', '--timestamp'] if team else []
        run('codesign', '--force', '--sign', identity, *options, app)
        if team:
            requirement = (f'=identifier "{config["id"]}" and anchor apple generic and '
                           f'certificate leaf[subject.OU] = "{team}" and '
                           'certificate leaf[field.1.2.840.113635.100.6.1.13] exists')
            run('codesign', '--verify', '--strict', '-R', requirement, app)
        run('ditto', '-c', '-k', '--norsrc', '--keepParent', app, archive)
        run('ditto', '-xk', archive, root)
        verify_app(root / app.name)
        (root / 'Applications').symlink_to('/Applications')
        run('hdiutil', 'create', '-quiet', '-volname', 'Vadu', '-format', 'ULMO',
            '-srcfolder', root, image)
        run('hdiutil', 'verify', '-quiet', image)
        mount = stage / 'mounted'
        mount.mkdir()
        run('hdiutil', 'attach', '-quiet', '-readonly', '-nobrowse', '-mountpoint', mount, image)
        try:
            verify_app(mount / app.name)
            visible = {p.name for p in mount.iterdir() if not p.name.startswith('.')}
            if visible != {app.name, 'Applications'}:
                raise ValueError(f'DMG 根目录展示项目异常：{sorted(visible)}')
            if os.readlink(mount / 'Applications') != '/Applications':
                raise ValueError('DMG 中的应用程序目录链接无效')
            for path in root.iterdir():
                if not path.is_symlink():
                    run('diff', '-rq', path, mount / path.name)
        finally:
            run('hdiutil', 'detach', '-quiet', mount)
        make_update_archive(app, update, stage)
        for file in (archive, image, update):
            output = file.replace(OUT / file.name)
            print(f'{output} ({output.stat().st_size / 1_000_000:.2f} MB)')


if __name__ == '__main__':
    main()
