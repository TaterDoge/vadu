import { createHash, createPublicKey, verify } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

// nsh/updater signs the context and the manifest, so this signature cannot
// be replayed as another signed document.
const CONTEXT = Buffer.from('nsh-updater-manifest\0');
const PLATFORMS = [
  'linux-x86_64',
  'macos-aarch64',
  'windows-aarch64',
  'windows-x86_64',
];

export function manifestBaseUrl(repo, tag) {
  return `https://github.com/${repo}/releases/download/${tag}`;
}

export function verifyManifestSignature(publicKey, manifest, signature) {
  const raw = Buffer.from(publicKey.trim(), 'base64');
  if (raw.length !== 32)
    throw Error('updater.publicKey 不是 32 字节 Ed25519 公钥');
  const key = createPublicKey({
    key: { kty: 'OKP', crv: 'Ed25519', x: raw.toString('base64url') },
    format: 'jwk',
  });
  return verify(
    null,
    Buffer.concat([CONTEXT, manifest]),
    key,
    Buffer.from(signature.trim(), 'base64'),
  );
}

function updateArchive(name, version, platform) {
  const extension = platform.startsWith('windows-') ? 'zip' : 'tar.gz';
  return `${name}-${version}-${platform}.${extension}`;
}

export function verifyRelease({ dist, notes, tag, repo, config }) {
  const version = config.version;
  if (tag !== `v${version}`)
    throw Error(`标签 ${tag} 与版本 ${version} 不一致`);
  if (!config.updater?.publicKey)
    throw Error('nsh.json 缺少 updater.publicKey');

  const manifestBytes = readFileSync(join(dist, 'latest.json'));
  const signature = readFileSync(join(dist, 'latest.json.sig'), 'utf8');
  if (
    !verifyManifestSignature(config.updater.publicKey, manifestBytes, signature)
  )
    throw Error('latest.json.sig 与 nsh.json 的 updater.publicKey 不匹配');

  let manifest;
  try {
    manifest = JSON.parse(manifestBytes);
  } catch {
    throw Error('latest.json 不是有效 JSON');
  }
  if (manifest.id !== config.id)
    throw Error(`latest.json 的应用 ID ${manifest.id} 与 nsh.json 不一致`);
  if (manifest.version !== version)
    throw Error(`latest.json 的版本 ${manifest.version} 与 nsh.json 不一致`);
  if (manifest.notes !== readFileSync(notes, 'utf8'))
    throw Error('latest.json 的更新说明与发布说明文件不一致');

  const base = manifestBaseUrl(repo, tag);
  const expectedFiles = new Set();
  for (const platform of PLATFORMS) {
    const file = updateArchive(config.name, version, platform);
    expectedFiles.add(file);
    const asset = manifest.platforms?.[platform];
    if (!asset) throw Error(`latest.json 缺少 ${platform} 更新包`);
    if (asset.url !== `${base}/${file}`)
      throw Error(`${platform} 的下载地址不是 ${base}/${file}`);
    const bytes = readFileSync(join(dist, file));
    if (asset.size !== bytes.length)
      throw Error(`${file} 的大小 ${bytes.length} 与 latest.json 不一致`);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    if (asset.sha256 !== sha256)
      throw Error(`${file} 的 SHA-256 与 latest.json 不一致`);
  }

  const archives = readdirSync(dist).filter(
    (file) =>
      file.startsWith(`${config.name}-${version}-`) &&
      (file.endsWith('.tar.gz') || file.endsWith('.zip')),
  );
  for (const file of archives) {
    if (!expectedFiles.has(file))
      throw Error(`未知更新包 ${file}，nsh update-manifest 未收录`);
  }
  return { manifest, files: archives.sort() };
}

function option(name) {
  const index = process.argv.indexOf(`--${name}`);
  if (index < 0 || !process.argv[index + 1]) throw Error(`缺少 --${name} 参数`);
  return process.argv[index + 1];
}

if (import.meta.main) {
  const dist = option('dist');
  const notes = option('notes');
  const tag = option('tag');
  const repo = option('repo');
  const config = JSON.parse(readFileSync('nsh.json', 'utf8'));
  const { manifest, files } = verifyRelease({
    dist,
    notes,
    tag,
    repo,
    config,
  });
  console.log(
    `已校验 Vadu ${manifest.version} 的签名清单：${files.map((file) => basename(file)).join(', ')}`,
  );
}
