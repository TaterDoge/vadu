"""Build a signed macOS app, a ZIP, a disk image and its update archive."""
import json
import os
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


# codesign 用证书指纹查找私钥。换证会影响已授予的系统权限。
RELEASE_CERTIFICATE = 'E0489B6232D69DC793A849E7BA80833EF17AD635'


def sign_app(app, bundle_id, keychain, release):
    if not keychain:
        if release:
            raise ValueError('发布构建需要配置 MACOS_SIGNING_KEYCHAIN')
        run('codesign', '--force', '--sign', '-', app)
        return
    # 自签名证书无需加入系统信任列表，直接从指定钥匙串签名。
    run('codesign', '--force', '--keychain', keychain, '--sign',
        RELEASE_CERTIFICATE, '--timestamp=none', app)
    requirement = f'identifier "{bundle_id}" and certificate leaf = H"{RELEASE_CERTIFICATE.lower()}"'
    run('codesign', '--verify', '--strict', '-R', '=' + requirement, app)
    # 同时验证系统实际记录的指定要求，拒绝只匹配本次构建哈希的签名。
    details = subprocess.check_output(
        ['codesign', '-d', '-r-', app], stderr=subprocess.STDOUT, text=True,
    )
    if f'designated => {requirement}' not in details.splitlines():
        raise ValueError('应用的指定要求未绑定发布证书和应用 ID')


def verify_app(app):
    run('codesign', '--verify', '--deep', '--strict', app)
    resources = app / 'Contents/Resources'
    for path in APP_RESOURCES:
        if not (resources / path).stat().st_size:
            raise ValueError(f'应用内资源为空：{path}')


def make_update_archive(app, archive, stage):
    # 按 NSH 的 tar 参数归档，确保更新包包含最终签名、许可和图标。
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
    release = env.get('MACOS_RELEASE') == 'true'
    keychain = env.get('MACOS_SIGNING_KEYCHAIN')
    # NSH 生成的中间包不会发布，所有资源写入后再签名并生成更新归档。
    run('nsh', 'package', '--target', 'macos', env=env)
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
        sign_app(app, config['id'], keychain, release)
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
