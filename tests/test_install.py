"""Exercise installs in isolated homes without needing a token or a C# checkout."""
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile
from tempfile import TemporaryDirectory
import xml.etree.ElementTree as ET
from zipfile import ZipFile

root = Path(__file__).resolve().parents[1]
installer = (root / 'install.sh').read_text()

with TemporaryDirectory(prefix='Xray install ') as tmp:
    work = Path(tmp)
    env = {k: v for k, v in os.environ.items() if not k.startswith('XRAY_')}
    env.update(HOME=tmp, DOTNET_CLI_HOME=tmp, DOTNET_NOLOGO='1',
               NUGET_PACKAGES=str(work / 'nuget'))

    def run(*args, stdin=None, ok=True):
        result = subprocess.run(args, cwd=work, env=env, input=stdin, text=True, capture_output=True)
        assert (result.returncode == 0) == ok, (args, result.stdout, result.stderr)
        return result.stdout if ok else result.stderr

    def install(*args, ok=True):
        return run('bash', '-s', '--', '--offline', work, *args, stdin=installer, ok=ok)

    # Use an independently built provider stub with the normal executable contract.
    archive = work / 'xray-csharp-linux-x64.tar.gz'
    provider = work / 'stub'
    provider.write_text("""#!/bin/sh
printf '{"version":1,"name":"%s","files":0,"warnings":[],"nodes":[]}' "$3" > "$2"
""")
    provider.chmod(0o755)
    with tarfile.open(archive, 'w:gz') as package:
        package.add(provider, arcname='providers/xray-provider-csharp')
    checksum = work / (archive.name + '.sha256')
    checksum.write_text(f'{hashlib.sha256(archive.read_bytes()).hexdigest()}  {archive.name}\n')
    for file in (root / 'dist').glob('xray-core-linux-x64.tar.gz*'):
        shutil.copy(file, work)

    cli = work / '.local/bin/xray'
    assert '--pack' in install('--stable', ok=False)
    install('--core-only')
    assert not run(cli, 'providers')
    assert (cli.resolve().parent / 'notices/blood/LICENSE').is_file()
    license_text = (root / 'LICENSE').read_bytes()
    assert (cli.resolve().parent / 'notices/xray-core/LICENSE').read_bytes() == license_text
    install()
    assert run(cli, 'providers').strip() == 'csharp'
    run(cli, 'map')
    report = work / 'xray.html'
    assert report.stat().st_size > 10000
    original = report.read_bytes()
    assert license_text in original
    assert 'exists' in run(cli, 'map', '.', ok=False)
    assert report.read_bytes() == original
    report.unlink()
    run(cli, 'map', '--provider', 'csharp', work)
    assert report.read_bytes() == original
    before = cli.resolve()
    install()
    assert before != cli.resolve() and not before.exists()

    other = work / 'another prefix/bin/xray'
    other.parent.mkdir(parents=True)
    other.write_text('unrelated')
    assert 'Refusing' in install('--prefix', other.parent.parent, ok=False)
    assert other.read_text() == 'unrelated'

    if '--dotnet' in sys.argv:
        install('--dotnet')
        tool = work / '.dotnet/tools/xray'
        assert run(tool, 'providers').strip() == 'csharp'
        run(tool, 'map', '.', 'managed.html')
        assert (work / 'managed.html').read_bytes() == original
        run('dotnet', 'tool', 'uninstall', '--global', 'HubertRybak.Xray')
        assert not tool.exists()

        install('--stable', '--pack', work / 'feed')
        version = ET.parse(root / 'packaging/dotnet/HubertRybak.Xray.nuspec').findtext('metadata/version')
        assert f'version: "{version}"' in (root / 'package.blood').read_text()
        with ZipFile(work / f'feed/HubertRybak.Xray.{version}.nupkg') as package:
            manifest = ET.fromstring(package.read('HubertRybak.Xray.nuspec'))
            assert manifest.findtext('{*}metadata/{*}version') == version
            license_tag = manifest.find('{*}metadata/{*}license')
            assert license_tag.get('type') == 'expression' and license_tag.text == 'MIT'
            assert package.read('tools/net10.0/any/notices/xray-core/LICENSE') == license_text
            assert 'tools/net10.0/any/notices/blood/LICENSE' in package.namelist()
            assert 'dotnet tool install --global HubertRybak.Xray' in package.read('README.md').decode()

    before = cli.resolve()
    archive.write_bytes(b'broken download')
    assert 'Checksum mismatch' in install(ok=False)
    assert before == cli.resolve() and run(cli, 'providers').strip() == 'csharp'
print('Install, upgrade, CLI defaults, collision and checksum checks passed')
