import { expect, test } from 'bun:test';
import { generateKeyPairSync, sign } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  manifestBaseUrl,
  verifyManifestSignature,
  verifyRelease,
} from './verify-release.mjs';

const context = Buffer.from('nsh-updater-manifest\0');
const config = {
  name: 'vadu',
  id: 'io.github.taterdoge.vadu',
  version: '0.2.0',
  updater: { github: 'TaterDoge/vadu', publicKey: '' },
};

function signed() {
  const pair = generateKeyPairSync('ed25519');
  const raw = pair.publicKey.export({ format: 'jwk' }).x;
  config.updater.publicKey = Buffer.from(raw, 'base64url').toString('base64');
  return (bytes) =>
    sign(null, Buffer.concat([context, bytes]), pair.privateKey).toString(
      'base64',
    );
}

test('校验 Ed25519 清单签名并拒绝被修改的清单', () => {
  const signManifest = signed();
  const bytes = Buffer.from('{"version":"0.2.0"}');
  expect(
    verifyManifestSignature(
      config.updater.publicKey,
      bytes,
      signManifest(bytes),
    ),
  ).toBe(true);
  expect(
    verifyManifestSignature(
      config.updater.publicKey,
      Buffer.from('{"version":"0.2.1"}'),
      signManifest(bytes),
    ),
  ).toBe(false);
});

test('清单地址、版本、说明和四个架构包的哈希必须一致', () => {
  const dir = mkdtempSync(join(tmpdir(), 'vadu-verify-'));
  const cwd = process.cwd();
  try {
    process.chdir(dir);
    const dist = join(dir, 'dist');
    mkdirSync(dist);
    const notes = join(dir, 'notes.md');
    writeFileSync(notes, '修复问题\n');
    const updates = {
      'linux-x86_64': Buffer.from('linux archive'),
      'macos-aarch64': Buffer.from('mac archive'),
      'windows-aarch64': Buffer.from('windows arm64 archive'),
      'windows-x86_64': Buffer.from('windows archive'),
    };
    const platforms = {};
    for (const [platform, bytes] of Object.entries(updates)) {
      const extension = platform.startsWith('windows-') ? 'zip' : 'tar.gz';
      const file = `vadu-0.2.0-${platform}.${extension}`;
      writeFileSync(join(dist, file), bytes);
      platforms[platform] = {
        url: `${manifestBaseUrl('TaterDoge/vadu', 'v0.2.0')}/${file}`,
        size: bytes.length,
        sha256: new Bun.CryptoHasher('sha256').update(bytes).digest('hex'),
      };
    }
    const manifest = {
      id: config.id,
      version: config.version,
      notes: '修复问题\n',
      platforms,
    };
    const bytes = Buffer.from(JSON.stringify(manifest));
    writeFileSync(join(dist, 'latest.json'), bytes);
    const signManifest = signed();
    writeFileSync(join(dist, 'latest.json.sig'), signManifest(bytes));

    const args = {
      dist,
      notes,
      tag: 'v0.2.0',
      repo: 'TaterDoge/vadu',
      config,
    };
    expect(verifyRelease(args).files).toEqual([
      'vadu-0.2.0-linux-x86_64.tar.gz',
      'vadu-0.2.0-macos-aarch64.tar.gz',
      'vadu-0.2.0-windows-aarch64.zip',
      'vadu-0.2.0-windows-x86_64.zip',
    ]);

    expect(() => verifyRelease({ ...args, tag: 'v0.2.1' })).toThrow('标签');
    const missing = { ...manifest, platforms: { ...platforms } };
    delete missing.platforms['linux-x86_64'];
    const missingBytes = Buffer.from(JSON.stringify(missing));
    writeFileSync(join(dist, 'latest.json'), missingBytes);
    writeFileSync(join(dist, 'latest.json.sig'), signManifest(missingBytes));
    expect(() => verifyRelease(args)).toThrow('缺少 linux-x86_64');
    const broken = { ...manifest, platforms: { ...platforms } };
    broken.platforms['macos-aarch64'] = {
      ...platforms['macos-aarch64'],
      sha256: '0'.repeat(64),
    };
    const brokenBytes = Buffer.from(JSON.stringify(broken));
    writeFileSync(join(dist, 'latest.json'), brokenBytes);
    writeFileSync(join(dist, 'latest.json.sig'), signManifest(brokenBytes));
    expect(() => verifyRelease(args)).toThrow('SHA-256');
  } finally {
    process.chdir(cwd);
    rmSync(dir, { recursive: true, force: true });
  }
});
