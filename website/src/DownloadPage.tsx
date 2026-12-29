import {
  ArrowRight,
  ArrowUpRight,
  Download,
  FileCheck2,
  History,
  Laptop,
  Monitor,
  Terminal,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { deviceDownloadUrl, installerUrl, platforms, releases } from './links';

const icons = { macOS: Laptop, Windows: Monitor, Linux: Terminal };

export function DownloadPage() {
  const [recommended, setRecommended] = useState('');
  useEffect(() => {
    void deviceDownloadUrl().then(setRecommended);
  }, []);

  return (
    <main className="mx-auto max-w-7xl px-4 pt-4 pb-12 sm:px-5">
      <div className="scenery rounded-3xl px-4 pt-10 pb-24 text-center sm:pt-14 sm:pb-36">
        <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">
          下载 <span className="text-[#2165f5]">Vadu</span>
        </h1>
        <a className="release mt-5 hover:underline" href={`${releases}/latest`}>
          最新稳定版 <ArrowUpRight size="1rem" />
        </a>
      </div>
      <div className="relative mx-auto -mt-14 grid max-w-6xl gap-5 px-2 sm:-mt-20 sm:px-5 md:grid-cols-3 md:max-lg:gap-3 md:max-lg:px-2 lg:gap-6">
        {platforms.map(({ name, requirement, packages }) => {
          const Icon = icons[name];
          return (
            <section
              key={name}
              className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xl shadow-blue-900/[0.08] md:max-lg:p-4 lg:p-8"
            >
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl bg-blue-50 text-blue-600">
                  <Icon size="1.375rem" aria-hidden />
                </span>
                <h2 className="text-2xl! lg:text-3xl!">{name}</h2>
              </div>
              <p className="mt-4 mb-6 text-sm text-slate-600">{requirement}</p>
              <div className="grid gap-3">
                {packages.map(({ arch, label, file }) => {
                  const href = installerUrl(name, arch, '64');
                  const current = href === recommended;
                  return (
                    <a
                      key={file}
                      href={href}
                      className={`flex min-h-14 items-center gap-2 rounded-xl px-4 py-3 font-semibold md:max-lg:px-2 md:max-lg:text-sm ${current ? 'bg-blue-600 text-white shadow-lg shadow-blue-800/20 hover:bg-blue-700' : 'bg-blue-50 text-blue-700 hover:bg-blue-100'}`}
                    >
                      <span className="mr-auto">
                        {label}
                        {current && (
                          <span className="block text-xs font-normal text-blue-50">
                            适用于此设备
                          </span>
                        )}
                      </span>
                      <span className="text-sm font-normal">
                        {file.slice(file.indexOf('.'))}
                      </span>
                      <Download size="1.125rem" />
                    </a>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
      <div className="mt-10 flex flex-wrap items-center justify-center gap-x-9 gap-y-5 text-sm text-slate-600">
        <Link className="more" to="/docs/install">
          安装与更新 <ArrowRight size="1rem" />
        </Link>
        <a
          className="flex items-center gap-2 hover:text-blue-700"
          href={`${releases}/latest/download/SHA256SUMS.txt`}
        >
          <FileCheck2 size="1rem" /> SHA256 校验和
        </a>
        <a
          className="flex items-center gap-2 hover:text-blue-700"
          href={releases}
        >
          <History size="1rem" /> 历史版本
        </a>
      </div>
    </main>
  );
}
