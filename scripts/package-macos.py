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
        run('ditto', '-c', '-k', '--norsrc', '--keepParent', app, archive)
        run(sys.executable, 'scripts/package-notices.py', archive)
        # 从实际分发的 ZIP 制作镜像，两种格式共用签名应用和全部许可声明。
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
