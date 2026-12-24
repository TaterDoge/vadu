import {
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  BookOpen,
  ChevronDown,
  Cloud,
  Command,
  Download,
  Keyboard,
  MousePointer2,
  Plus,
  ScanText,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { Demo } from './Demo';
import { releases } from './links';

const inputs = [
  {
    name: '划词翻译',
    icon: MousePointer2,
    intro:
      '阅读英文文章时，选中想了解的文字，指向翻译图标即可查看结果。macOS 支持设置最短选区和排除语言。',
    path: 'input',
  },
  {
    name: '截图识字',
    icon: ScanText,
    intro:
      '视频字幕和图片里的字也能选。绑定 OCR 快捷键，拖动框选区域，在本机识别文字后直接复制或提交翻译。',
    path: 'input',
  },
  {
    name: '快捷键输入',
    icon: Keyboard,
    intro:
      '设置自己的全局快捷键，随时唤起翻译浮窗。按 Enter 翻译，Shift + Enter 换行，连按两次 Esc 收起。',
    path: 'start',
  },
];
function Workflows() {
  const [index, setIndex] = useState(0);
  return (
    <section className="blockspace grid items-center gap-12 lg:grid-cols-[.85fr_1.15fr] lg:gap-20">
      <div>
        <div className="eyebrow">输入方式</div>
        <h2>看到哪里，译到哪里</h2>
        <div className="mt-9">
          {inputs.map(({ name, icon: Icon, intro, path }, i) => (
            <div key={name} className="border-b border-slate-200 py-5">
              <button
                aria-expanded={i === index}
                onClick={() => setIndex(i)}
                className={`flex w-full items-center gap-3 text-lg font-semibold ${index === i ? 'text-blue-600' : ''}`}
              >
                <Icon size={22} />
                {name}
                {index === i ? (
                  <ChevronDown size={18} className="ml-auto" />
                ) : (
                  <Plus size={18} className="ml-auto" />
                )}
              </button>
              {i === index && (
                <div className="pl-9">
                  <p className="my-4 leading-7 text-slate-600">{intro}</p>
                  <Link className="more" to={'/docs/' + path}>
                    查看操作步骤 <ArrowRight size={16} />
                  </Link>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
      <div
        className={`grid min-h-90 place-items-center overflow-hidden rounded-[32px] p-6 sm:min-h-112 sm:p-12 ${index === 1 ? 'scenery' : 'bg-gradient-to-br from-sky-100 via-blue-100 to-indigo-200'}`}
        aria-hidden="true"
      >
        <motion.div
          key={index}
          initial={{ opacity: 0, scale: 0.97 }}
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
  {
    title: '调整翻译风格',
    text: '为邮件、技术文档或日常对话编写不同的提示词，用同一句原文试用草稿。',
    icon: SlidersHorizontal,
    path: 'window',
    color: 'bg-indigo-50 text-indigo-700',
  },
  {
    title: '听原文，也听例句',
    text: '选择有道、Google、Bing 或百度朗读，也可以在 Mac 上使用系统语音。',
    icon: AudioLines,
    path: 'window',
    color: 'bg-sky-50 text-sky-700',
  },
  {
    title: '带走你的设置',
    text: '将模型配置、提示词和快捷键导出到本地或 WebDAV。恢复后重新填写密钥。',
    icon: Cloud,
    path: 'backup',
    color: 'bg-teal-50 text-teal-700',
  },
];
const faq = [
  [
    '翻译需要自己提供 API Key 吗？',
    '需要。添加支持 Chat Completions、Responses 或 Anthropic Messages 的服务商，填写地址和密钥并选择模型。服务商可能按量收费，同时启用多个模型会分别产生请求。',
    'start',
  ],
  [
    '可以完全离线使用吗？',
    '首次下载 OCR 模型后，可在本机识别并复制截图文字。翻译、词典和长句分析需要连接配置的模型服务。',
    'input',
  ],
  [
    '我的原文和密钥会保存在哪里？',
    'API Key 明文保存在本机 storage.json，请勿分享。参与翻译的服务商会收到原文和提示词，启用工具模型或在线朗读也可能发送文字。',
    'privacy',
  ],
  [
    '测试版支持哪些系统？',
    '构建目标包括 macOS 15 及以上的 Apple Silicon 设备、Windows x64、Windows ARM64 和 Linux x86_64。请以 Releases 附件为准。初期构建尚无正式代码签名或 Apple 公证，系统可能阻止运行。',
    'install',
  ],
];
export function Home() {
  return (
    <main>
      <section className="hero relative isolate -mt-20 px-4 pt-32 text-center sm:pt-36">
        <Link
          to="/changelog"
          className="inline-flex items-center gap-2 rounded-full border border-white bg-white/60 px-4 py-1.5 text-sm font-medium text-blue-800 shadow-xs backdrop-blur-sm hover:bg-white"
        >
          <Sparkles size={15} /> 0.1.0 公开测试计划 <ArrowRight size={15} />
        </Link>
        <h1 className="mt-6 text-[clamp(2.1rem,6vw,5.4rem)] leading-tight font-bold tracking-[-.055em]">
          一句原文，<span className="text-blue-600">多种译法</span>
        </h1>
        <p className="mx-auto mt-5 max-w-[33em] text-base leading-relaxed text-slate-600 sm:text-xl">
          Vadu 是一款开源桌面翻译工具。划词、截图或直接输入，
          <br className="hidden sm:block" />
          在一个浮窗里对照多个模型的译文。
        </p>
        <div className="mt-7 flex justify-center gap-3">
          <a className="cta" href={releases}>
            <Download size={19} />
            下载测试版
          </a>
          <Link to="/docs" className="cta secondary">
            <BookOpen size={19} />
            使用文档
          </Link>
        </div>
        <p className="mt-4 text-[13px] font-medium text-slate-600">
          macOS 15+ Apple Silicon · Windows x64 / ARM64 · Linux x86_64
        </p>
        <Demo />
      </section>
      <Workflows />
      <section className="bg-[#f5f8fc]">
        <div className="blockspace">
          <div className="eyebrow">个性化设置</div>
          <h2>让翻译贴合你的习惯</h2>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {cards.map(({ title, text, icon: Icon, path, color }) => (
              <Link
                key={title}
                to={'/docs/' + path}
                className="group rounded-3xl border border-slate-200/70 bg-white p-7 shadow-xs transition hover:-translate-y-1 hover:shadow-lg"
              >
                <div
                  className={
                    'mb-8 grid size-13 place-items-center rounded-2xl ' + color
                  }
                >
                  <Icon size={26} />
                </div>
                <h3 className="flex items-center justify-between text-xl font-bold">
                  {title}
                  <ArrowUpRight
                    size={20}
                    className="text-slate-400 group-hover:text-blue-600"
                  />
                </h3>
                <p className="mt-3 leading-7 text-slate-600">{text}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>
      <section className="blockspace grid items-start gap-8 md:grid-cols-[1fr_2fr]">
        <div>
          <div className="eyebrow">使用前须知</div>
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
                  size={19}
                />
              </summary>
              <p className="my-4 leading-8 text-slate-600">{answer}</p>
              <Link className="more" to={'/docs/' + path}>
                阅读文档 <ArrowRight size={16} />
              </Link>
            </details>
          ))}
        </div>
      </section>
      <section className="scenery mx-auto mb-20 max-w-6xl px-6 py-20 text-center sm:rounded-[36px]">
        <img
          className="mx-auto mb-4 w-20"
          src="./vadu-transparent.png"
          alt=""
        />
        <h2>开始你的第一次翻译</h2>
        <Link to="/docs/install" className="cta mt-7">
          安装 Vadu <ArrowRight size={18} />
        </Link>
      </section>
    </main>
  );
}
