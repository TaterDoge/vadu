"""Build a signed macOS app, a ZIP and a compressed drag-to-install disk image."""
import os
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory


PROJECT = Path(__file__).resolve().parents[1]
OUT = PROJECT / '.nsh' / 'out'


def run(*args, **kwargs):
    subprocess.run(args, cwd=PROJECT, check=True, **kwargs)


def main():
    # 只调整本次 macOS 发布构建，沿用 NSH runner 的 LTO、符号和 panic 设置。
    env = os.environ.copy()
    env.setdefault('CARGO_PROFILE_RUNNER_OPT_LEVEL', 'z')
    run('nsh', 'package', '--target', 'macos', '--sign', '-', env=env)
    app = OUT / 'vadu.app'
    arch = subprocess.check_output(
        ['lipo', '-archs', app / 'Contents/MacOS/vadu'], text=True,
    ).strip()
    name = f'vadu-macos-{arch}'
    with TemporaryDirectory(prefix='vadu-macos-', dir=OUT) as directory:
        stage = Path(directory)
        archive = stage / f'{name}.zip'
        image = stage / f'{name}.dmg'
        root = stage / 'volume'
        # 系统静态图标使用白底，保留 NSH 生成的透明 AppIcon.icns 供运行时使用。
        icons = stage / 'Launcher.iconset'
        resources = app / 'Contents/Resources'
        run('swift', 'scripts/macos-launcher-icon.swift', 'assets/icon.png', icons)
        run('iconutil', '-c', 'icns', icons, '-o', resources / 'Launcher.icns')
        run('plutil', '-replace', 'CFBundleIconFile', '-string', 'Launcher', app / 'Contents/Info.plist')
        # 将许可随应用安装，资源变动后重新签名，再生成 ZIP 和 DMG。
        run(sys.executable, 'scripts/package-notices.py', app)
        run('codesign', '--force', '--sign', '-', app)
        run('ditto', '-c', '-k', '--norsrc', '--keepParent', app, archive)
        run('ditto', '-xk', archive, root)
        run('codesign', '--verify', '--deep', '--strict', root / app.name)
        (root / 'Applications').symlink_to('/Applications')
        run('hdiutil', 'create', '-quiet', '-volname', 'Vadu', '-format', 'ULMO',
            '-srcfolder', root, image)
        run('hdiutil', 'verify', '-quiet', image)
        mount = stage / 'mounted'
        mount.mkdir()
        run('hdiutil', 'attach', '-quiet', '-readonly', '-nobrowse', '-mountpoint', mount, image)
        try:
            run('codesign', '--verify', '--deep', '--strict', mount / app.name)
            visible = {p.name for p in mount.iterdir() if not p.name.startswith('.')}
            if visible != {app.name, 'Applications'}:
                raise ValueError(f'DMG 根目录展示项目异常：{sorted(visible)}')
            resources = mount / app.name / 'Contents/Resources'
            for path in ('Launcher.icns', 'AppIcon.icns', 'LICENSE', 'NOTICE',
                         'assets/licenses/Rust-dependencies.txt'):
                if not (resources / path).stat().st_size:
                    raise ValueError(f'应用内资源为空：{path}')
            if os.readlink(mount / 'Applications') != '/Applications':
                raise ValueError('DMG 中的应用程序目录链接无效')
            for path in root.iterdir():
                if not path.is_symlink():
                    run('diff', '-rq', path, mount / path.name)
        finally:
            run('hdiutil', 'detach', '-quiet', mount)
        for file in (archive, image):
            output = file.replace(OUT / file.name)
            print(f'{output} ({output.stat().st_size / 1_000_000:.2f} MB)')


if __name__ == '__main__':
    main()
