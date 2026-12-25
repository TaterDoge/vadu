import importlib.util
import io
import json
import struct
import shutil
import sys
import tarfile
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from zipfile import ZipFile


SCRIPTS = Path(__file__).resolve().parent


def load(filename):
    spec = importlib.util.spec_from_file_location(
        filename.replace('-', '_').replace('.py', ''), SCRIPTS / filename,
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


macos = load('package-macos.py')
windows = load('package-windows.py')
notices = load('package-notices.py')


class ArchiveNamingTest(unittest.TestCase):
    def test_macos_update_archive_uses_nsh_platform_name(self):
        self.assertEqual(
            macos.update_archive_name('vadu', '0.2.0', 'arm64'),
            'vadu-0.2.0-macos-aarch64.tar.gz',
        )
        self.assertEqual(
            macos.update_archive_name('vadu', '0.2.0', 'x86_64'),
            'vadu-0.2.0-macos-x86_64.tar.gz',
        )
        with self.assertRaises(ValueError):
            macos.update_platform('universal')

    def test_windows_update_archive_uses_nsh_platform_name(self):
        self.assertEqual(
            windows.update_archive_name('vadu', '0.2.0', 'x86_64'),
            'vadu-0.2.0-windows-x86_64.zip',
        )

        self.assertEqual(
            windows.update_archive_name('vadu', '0.2.0', 'aarch64'),
            'vadu-0.2.0-windows-aarch64.zip',
        )

    def test_notices_accept_final_archive_names(self):
        self.assertEqual(notices.platform_of(Path('vadu.app')), 'macos')
        self.assertEqual(
            notices.platform_of(Path('vadu-0.2.0-windows-x86_64.zip')),
            'windows',
        )
        with self.assertRaises(ValueError):
            notices.platform_of(Path('vadu.dmg'))

    @patch.object(notices, 'rust_notices', return_value=['Linux dependencies'])
    def test_linux_notices_stay_inside_app(self, inventory):
        with tempfile.TemporaryDirectory() as directory:
            app = Path(directory) / 'vadu'
            (app / 'nsh').mkdir(parents=True)
            (app / 'nsh/app.json').write_text('{}', encoding='utf-8')
            notices.add_notices(app)
            inventory.assert_called_once_with('linux')
            self.assertEqual((app / 'LICENSE').read_bytes(), Path('LICENSE').read_bytes())
            self.assertEqual((app / 'NOTICE').read_bytes(), Path('NOTICE').read_bytes())
            kubai = Path('assets/licenses/Kubai-Icons-LICENSE.txt')
            self.assertEqual((app / kubai).read_bytes(), kubai.read_bytes())
            self.assertEqual((app / 'assets/licenses/Rust-dependencies.txt').read_text(
                encoding='utf-8'), 'Linux dependencies')


class MacSigningTest(unittest.TestCase):
    @patch.object(macos, 'run')
    def test_only_local_builds_can_default_to_ad_hoc(self, run):
        with self.assertRaises(ValueError):
            macos.sign_app('app', 'id', None, True)
        run.assert_not_called()
        macos.sign_app('app', 'id', None, False)
        run.assert_called_once_with('codesign', '--force', '--sign', '-', 'app')

    @patch.object(macos, 'run')
    @patch.object(macos.subprocess, 'check_output')
    def test_release_pins_leaf_and_bundle_identifier(self, output, run):
        cert = macos.RELEASE_CERTIFICATE
        requirement = f'identifier "id" and certificate leaf = H"{cert.lower()}"'
        output.return_value = f'Executable=app\ndesignated => {requirement}\n'
        macos.sign_app('app', 'id', 'test.keychain', True)
        run.assert_any_call('codesign', '--force', '--keychain', 'test.keychain',
                            '--sign', cert, '--timestamp=none', 'app')
        run.assert_called_with('codesign', '--verify', '--strict', '-R', '=' + requirement, 'app')
        for dr in ('cdhash H"1234"', requirement.replace('"id"', '"other"'),
                   requirement.replace(cert.lower(), 'a' * 40)):
            output.return_value = f'designated => {dr}'
            with self.assertRaises(ValueError):
                macos.sign_app('app', 'id', 'test.keychain', True)


class MacUpdateArchiveTest(unittest.TestCase):
    @unittest.skipIf(sys.platform == 'win32', 'macOS tar 包在 macOS 构建')
    def test_update_archive_has_one_top_level_app_and_final_resources(self):
        with tempfile.TemporaryDirectory() as directory:
            stage = Path(directory)
            app = stage / 'vadu.app'
            resources = app / 'Contents' / 'Resources'
            resources.mkdir(parents=True)
            (resources / 'Launcher.icns').write_bytes(b'icon')
            archive = stage / 'vadu-0.2.0-macos-aarch64.tar.gz'
            old_out, old_verify = macos.OUT, macos.verify_app
            macos.OUT = stage
            macos.verify_app = lambda app: None
            try:
                macos.make_update_archive(app, archive, stage)
            finally:
                macos.OUT, macos.verify_app = old_out, old_verify
            with tarfile.open(archive) as package:
                names = package.getnames()
            self.assertTrue(all(name == 'vadu.app' or name.startswith('vadu.app/') for name in names))
            self.assertIn('vadu.app/Contents/Resources/Launcher.icns', names)


class WindowsArchiveTest(unittest.TestCase):
    @staticmethod
    def pe(machine):
        return b'MZ' + bytes(58) + struct.pack('<I', 128) + bytes(64) + b'PE\0\0' + struct.pack('<H', machine)

    def test_executable_arch(self):
        self.assertEqual(windows.executable_arch(io.BytesIO(self.pe(0x8664))), 'x86_64')
        for data in (b'', self.pe(0x014c), self.pe(0xAA64)[:-1]):
            with self.assertRaises(RuntimeError):
                windows.executable_arch(io.BytesIO(data))

    def test_build_and_validate_corrected_final_zip(self):
        with tempfile.TemporaryDirectory() as directory:
            stage = Path(directory)
            app = stage / 'vadu'
            (app / 'nsh' / 'assets').mkdir(parents=True)
            (app / 'nsh' / 'app.json').write_text(json.dumps({
                'name': 'vadu',
                'id': 'io.github.taterdoge.vadu',
                'version': '0.2.0',
                'schemes': ['vadu'],
            }), encoding='utf-8')
            updater = {
                'id': 'io.github.taterdoge.vadu',
                'name': 'vadu',
                'version': '0.2.0',
                'build': 2,
                'github': 'TaterDoge/vadu',
            }
            (app / 'nsh' / 'assets' / 'nsh-updater.json').write_text(
                json.dumps(updater), encoding='utf-8',
            )
            (app / 'nsh' / 'bundle.nshc').write_bytes(b'bundle')
            (app / 'nsh' / 'icon.ico').write_bytes(b'icon')
            (app / 'vadu.exe').write_bytes(self.pe(0xAA64))
            (stage / 'LICENSE').write_text('MIT', encoding='utf-8')
            (stage / 'NOTICE').write_text('NOTICE', encoding='utf-8')
            (stage / 'assets' / 'licenses').mkdir(parents=True)
            (stage / 'assets' / 'licenses' / 'Rust-dependencies.txt').write_text(
                'crates', encoding='utf-8',
            )
            archive = windows.build_archive(stage, 'vadu')
            # 许可声明追加到应用目录内，更新包只能保留一个顶层目录。
            notices.rust_notices = lambda platform: iter(['crates'])
            notices.add_notices(archive)
            arch = windows.validate_archive(
                archive, 'vadu', '0.2.0', ['vadu'], True, updater,
            )
            self.assertEqual(arch, 'aarch64')

            bad = stage / 'bad.zip'
            shutil.copy2(archive, bad)
            with ZipFile(bad, 'a') as package:
                package.writestr('LICENSE', 'not inside the app')
            with self.assertRaisesRegex(RuntimeError, '顶层目录'):
                windows.validate_archive(
                    bad, 'vadu', '0.2.0', ['vadu'], True, updater,
                )

            with self.assertRaises(RuntimeError):
                windows.validate_archive(
                    archive, 'vadu', '0.2.1', ['vadu'], True, updater,
                )


if __name__ == '__main__':
    unittest.main()
