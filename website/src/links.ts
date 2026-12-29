export const repo = 'https://github.com/TaterDoge/vadu';
export const releases = repo + '/releases';

export const platforms = [
  {
    name: 'macOS',
    requirement: 'macOS 15 及以上',
    packages: [
      { arch: 'arm', label: 'Apple 芯片', file: 'vadu-macos-arm64.dmg' },
    ],
  },
  {
    name: 'Windows',
    requirement: '64 位系统',
    packages: [
      { arch: 'x86', label: 'x64', file: 'vadu-windows-x86_64.zip' },
      { arch: 'arm', label: 'ARM64', file: 'vadu-windows-aarch64.zip' },
    ],
  },
  {
    name: 'Linux',
    requirement: '基于 Ubuntu 24.04 构建',
    packages: [
      { arch: 'x86', label: 'x86_64', file: 'vadu-linux-x86_64.tar.gz' },
    ],
  },
] as const;

export const installerFiles = new Set<string>(
  platforms.flatMap(({ packages }) => packages.map(({ file }) => file)),
);

export function installerUrl(
  platform: string,
  architecture: string,
  bitness: string,
) {
  const system = platforms.find(({ name }) => name === platform);
  const file = system?.packages.find(({ arch }) => arch === architecture)?.file;
  return bitness === '64' && file
    ? `${releases}/latest/download/${file}`
    : releases;
}

type ClientHints = {
  platform: string;
  getHighEntropyValues(
    keys: string[],
  ): Promise<{ architecture?: string; bitness?: string }>;
};

export async function deviceDownloadUrl() {
  const hints = (navigator as Navigator & { userAgentData?: ClientHints })
    .userAgentData;
  if (!hints) return releases;
  try {
    const { architecture, bitness } = await hints.getHighEntropyValues([
      'architecture',
      'bitness',
    ]);
    return installerUrl(hints.platform, architecture ?? '', bitness ?? '');
  } catch {
    return releases;
  }
}
