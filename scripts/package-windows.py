import json
import shutil
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile


def main():
    project = Path(__file__).resolve().parents[1]
    config = json.loads((project / 'nsh.json').read_text(encoding='utf-8'))
    name = config['name']
    schemes = config['schemes']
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
        archive = stage / f'{name}.zip'

        # shortcut: NSH 0.8.1 漏写 Windows 包的 schemes，上游打包器修复后可移除。
        if metadata.get('schemes') != schemes:
            metadata['schemes'] = schemes
            manifest.write_text(json.dumps(metadata, ensure_ascii=False), encoding='utf-8')
            shutil.make_archive(str(archive.with_suffix('')), 'zip', stage, name)

        with ZipFile(archive) as package:
            packaged_metadata = json.loads(package.read(f'{name}/nsh/app.json'))
            if packaged_metadata.get('schemes') != schemes:
                raise RuntimeError('Windows ZIP 的协议注册项与 nsh.json 不一致')

        output = out / f'{name}-windows.zip'
        archive.replace(output)
        print(f'Windows ZIP: {output}')


if __name__ == '__main__':
    main()
