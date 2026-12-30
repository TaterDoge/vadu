import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  Command,
  Download,
  Keyboard,
  MousePointer2,
  Plus,
  ScanText,
  Sparkles,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useLayoutEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { createSwarmReveal } from '../packages/swarm-reveal/src';
import '../packages/swarm-reveal/src/style.css';
import { Demo } from './Demo';
import { LightRays } from './LightRays';
import { deviceDownloadUrl, releases } from './links';

const inputs = [
  {
    name: '划词翻译',
    icon: MousePointer2,
    intro:
      '在 macOS 上选中文字，将指针移到翻译图标上即可翻译。也可以改为点击图标后再翻译。',
    path: 'input',
  },
  {
    name: '截图识字',
    icon: ScanText,
    intro:
      '框选图片或视频字幕，Vadu 会在本机识别文字。用「OCR 复制」复制原文，或用「OCR 翻译」查看译文。',
    path: 'input',
  },
  {
    name: '快捷键输入',
    icon: Keyboard,
    intro:
      '用自定义快捷键打开浮窗，输入或粘贴原文。按 Enter 翻译，Shift + Enter 换行，连按两次 Esc 隐藏浮窗。',
    path: 'start',
  },
];
function Workflows() {
  const [index, setIndex] = useState(0);
  return (
    <section
      data-section="inputs"
      className="blockspace relative grid items-center gap-12 lg:grid-cols-2 lg:gap-24"
    >
      <div>
        <hr className="absolute inset-x-(--landing-gutter) top-0 border-slate-200" />
        <div data-type="text" className="eyebrow">
          01 / 输入方式
        </div>
        <h2>划词、截图或直接输入</h2>
        <div className="mt-9">
          {inputs.map(({ name, icon: Icon, intro, path }, i) => (
            <div key={name} className="py-4">
              <button
                data-type="text"
                aria-expanded={i === index}
                onClick={() => setIndex(i)}
                className={`flex w-full items-center gap-3 text-lg font-semibold ${index === i ? 'text-blue-600' : ''}`}
              >
                <Icon size="1.375rem" />
                {name}
                {index === i ? (
                  <ChevronDown size="1.125rem" className="ml-auto" />
                ) : (
                  <Plus size="1.125rem" className="ml-auto" />
                )}
              </button>
              {i === index && (
                <div className="pl-9">
                  <p className="my-4 leading-7 text-slate-600">{intro}</p>
                  <Link data-type="text" className="more" to={'/docs/' + path}>
                    查看操作步骤 <ArrowRight size="1rem" />
                  </Link>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
      <div
        data-frame
        className={`grid min-h-90 place-items-center overflow-hidden rounded-3xl p-6 sm:min-h-112 sm:p-12 lg:order-first ${index === 1 ? 'scenery' : 'bg-[#e9f2ff]'}`}
        aria-hidden="true"
      >
        <motion.div
          key={index}
          initial={false}
          animate={{ opacity: 1, scale: 1 }}
          className="w-full max-w-100"
        >
          {index === 0 ? (
            <div className="rounded-2xl bg-white p-6 shadow-xl shadow-blue-900/10 sm:p-9">
              <div className="mb-6 flex gap-2">
                <span className="h-2 w-16 rounded bg-slate-200" />
                <span className="h-2 w-8 rounded bg-slate-100" />
              </div>
              <p className="font-serif text-xl leading-relaxed sm:text-2xl">
                We followed the trail through the <br />
                <span className="relative mr-6 bg-blue-200">
                  evergreen
                  <img
                    className="absolute -top-4 -right-8 w-9"
                    src="./vadu-transparent.png"
                    alt=""
                  />
                  <MousePointer2 className="absolute top-2 -right-6 fill-slate-900 text-white" />
                </span>{' '}
                forest, just as the sun came up.
              </p>
              <div className="mt-4 -mr-2 rounded-xl border border-slate-100 bg-white p-4 shadow-lg sm:-mr-14 sm:ml-12">
                <b>evergreen</b>
                <span className="ml-3 text-xs text-slate-500">
                  /ˈevərɡriːn/
                </span>
                <p className="mt-1 text-sm">adj. 常绿的，四季常青的</p>
              </div>
            </div>
          ) : index === 1 ? (
            <div className="text-center">
              <div className="border-2 border-dashed border-white bg-slate-900/50 p-4 font-serif text-2xl text-white">
                Beyond the mountains
              </div>
              <p className="mx-auto mt-4 w-fit rounded-xl bg-white px-6 py-3 shadow">
                群山之外
              </p>
            </div>
          ) : (
            <div className="rounded-2xl bg-white p-7 text-center shadow-xl shadow-blue-900/15">
              <p className="text-sm text-slate-500">
                唤起翻译浮窗 · 示例快捷键
              </p>
              <div className="mt-6 flex items-center justify-center gap-3">
                <kbd>
                  <Command />
                </kbd>{' '}
                + <kbd>Shift</kbd> + <kbd>V</kbd>
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </section>
  );
}
const cards = [
  [
    'dictionary',
    '单词词典',
    '查看音标、释义和双语例句，听单词发音，比较近义词的用法。',
    'full',
  ],
  [
    'sentence',
    '长难句分析',
    '对照译文看英语句子的主干，点选从句或短语查看语法解释。',
    'full',
  ],
  [
    'providers',
    '模型服务商',
    '为每个服务商选好模型，在同一浮窗对照译文。每张卡片都可以切换模型或复制译文。',
    'settings',
  ],
  [
    'prompts',
    '翻译提示词',
    '切换内置模板，或自定义提示词，指定译文的语气和用词。',
    'settings',
  ],
  [
    'shortcuts',
    '全局快捷键',
    '分别为打开浮窗、截图翻译和复制截图文字设置快捷键。',
    'preferences',
  ],
  [
    'themes',
    '外观设置',
    '切换浅色或深色模式，自选主题色和 Apple、WinUI 3 或 shadcn/ui 界面风格。',
    'preferences',
  ],
  [
    'backup',
    '备份与恢复',
    '通过本地文件或 WebDAV 备份和恢复偏好设置、提示词与模型配置。',
    'backup',
  ],
];
const faq = [
  [
    '翻译需要自己提供 API Key 吗？',
    '需要。添加翻译服务商时，填入接口地址和 API Key，再选择模型。多个服务商参与翻译时，Vadu 会分别发送请求，费用按各自的计费规则计算。',
    'start',
  ],
  [
    '哪些功能可以离线使用？',
    '首次联网下载识别模型后，可以离线框选并复制图片或字幕中的文字。翻译、查词和长难句分析需要连接你配置的模型服务。',
    'input',
  ],
  [
    '原文会发给谁？密钥存在哪里？',
    '参与翻译的服务商会收到原文和提示词。启用工具模型后，原文还可能用于判断是否查词。在线朗读服务会收到朗读内容。API Key 以明文保存在本机的 storage.json 中，请勿分享该文件。',
    'privacy',
  ],
  [
    'Vadu 支持哪些操作系统？',
    'Vadu 支持搭载 Apple Silicon 的 Mac（macOS 15 或更高版本）、Windows（x64 或 ARM64）和 Linux（x86_64）。点击「下载」会自动匹配安装包。如果浏览器无法识别系统或处理器架构，请在 GitHub Releases 手动选择。',
    'install',
  ],
];

// 路由切换会重新挂载首页，模块状态保留到整页刷新。
const playedSections = new Set<string>();

export function Home() {
  const [downloadUrl, setDownloadUrl] = useState(releases);
  useEffect(() => {
    void deviceDownloadUrl().then(setDownloadUrl);
  }, []);

  useLayoutEffect(() => {
    const swarm = createSwarmReveal(document.getElementById('root')!, {
      playedSections,
      cursors: 7,
      orbit: { logo: './vadu-transparent.png' },
      names: ['Lin', 'Bo', 'Kai', 'Yu', 'An', 'Jo', 'Mo'],
      targets: '[data-frame],[data-type],h2,h3,p,summary,hr,img',
    });
    return swarm.destroy;
  }, []);
  return (
    <main className="landing">
      <LightRays />
      <section data-section="hero" data-intro className="hero">
        <div className="pitch">
          <Link data-type="text" to="/changelog" className="release">
            <Sparkles size="0.9375rem" /> Vadu 0.3.0 更新日志{' '}
            <ArrowRight size="0.9375rem" />
          </Link>
          <h1>
            <span data-type="text" data-scale="0.72">
              一句原文
            </span>
            <span data-type="text" data-scale="0.72" data-delay="360">
              多种译法
            </span>
          </h1>
          <p>
            在同一个浮窗里对照多个模型的译文。遇到生词，查看释义和例句。读到英语长句，逐段查看语法解释。
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a data-frame className="cta" href={downloadUrl}>
              <Download size="1.125rem" />
              下载
            </a>
            <Link data-type="border" to="/docs" className="cta secondary">
              <BookOpen size="1.125rem" />
              使用文档
            </Link>
          </div>
          <p className="platforms">
            开源桌面翻译 · macOS 15+ (Apple Silicon) · Windows · Linux
          </p>
        </div>
        <Demo />
      </section>
      <Workflows />
      <section data-section="features">
        <div className="blockspace">
          <hr className="mb-14 border-slate-200" />
          <div data-type="text" className="eyebrow">
            02 / 功能一览
          </div>
          <h2>查词、分析长句与自定义翻译</h2>
          <div className="gallery">
            {cards.map(([image, title, text, size], i) => (
              <article
                key={image}
                data-frame
                data-repeat={size}
                data-delay={i * 270}
                className={'feature ' + size}
              >
                <div data-type="media" className="feature-media">
                  <img
                    data-rv-skip
                    loading="lazy"
                    src={`./screens/${image}.webp`}
                    alt={size === 'full' ? `Vadu 翻译浮窗 · ${title}` : ''}
                  />
                </div>
                <div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section
        data-section="faq"
        className="blockspace grid items-start gap-8 md:grid-cols-[1fr_2fr]"
      >
        <div>
          <div data-type="text" className="eyebrow">
            03 / 使用前须知
          </div>
          <h2>常见问题</h2>
        </div>
        <div>
          {faq.map(([title, answer, path]) => (
            <details
              className="group border-b border-slate-200 py-6"
              key={title}
            >
              <summary className="flex cursor-pointer items-center justify-between gap-3 text-lg font-semibold">
                {title}
                <Plus
                  className="shrink-0 transition group-open:rotate-45"
                  size="1.1875rem"
                />
              </summary>

              <p className="my-4 leading-8 text-slate-600">{answer}</p>
              <Link data-type="text" className="more" to={'/docs/' + path}>
                阅读文档 <ArrowRight size="1rem" />
              </Link>
            </details>
          ))}
        </div>
      </section>
      <section data-section="install" className="install py-12">
        <div
          data-frame
          className="scenery rounded-3xl px-4 pt-12 pb-28 text-center"
        >
          <img
            className="mx-auto mb-4 w-20"
            src="./vadu-transparent.png"
            alt=""
          />
          <h2>用 Vadu 对照不同译法</h2>
          <Link data-frame to="/docs/install" className="cta mt-7">
            安装 Vadu <ArrowRight size="1.125rem" />
          </Link>
        </div>
      </section>
    </main>
  );
}
