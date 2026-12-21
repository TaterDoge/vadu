import {
  ArrowRightLeft,
  BookOpen,
  Check,
  Copy,
  Layers,
  Network,
  RefreshCw,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';

const modes = [
  ['译文对照', Layers],
  ['单词词典', BookOpen],
  ['长句分析', Network],
] as const;
const examples = [
  {
    source: 'The mountains are calling and I must go.',
    translations: ['群山在召唤，我必须出发。', '山野在呼唤我，我心向往之。'],
    word: 'calling',
    phonetic: '/ˈkɔːlɪŋ/',
    meaning: 'n. 使命，天职　v. 呼唤，召唤（call 的现在分词）',
    sample: 'She found her calling in teaching.',
    cn: '她在教学中找到了自己的使命。',
    parts: ['The mountains', 'are calling', 'I', 'must go'],
    note: 'and 连接两个并列分句。前半句用现在进行时，后半句用 must 表达强烈的决心。',
  },
  {
    source: 'The sky cleared and the stars came out.',
    translations: ['天空放晴了，星星出来了。', '云开雾散，繁星显现。'],
    word: 'clear',
    phonetic: '/klɪr/',
    meaning: 'adj. 清晰的，晴朗的　v. 消散，放晴',
    sample: 'The fog cleared before noon.',
    cn: '大雾在中午之前散去了。',
    parts: ['The sky', 'cleared', 'the stars', 'came out'],
    note: '两个分句都用一般过去时。came out 是短语动词，在这里表示星星显现出来。',
  },
];
function CopyText({ value }: { value: string }) {
  const [status, setStatus] = useState('');
  return (
    <button
      aria-label="复制示例译文"
      className="ml-auto text-sm text-slate-500 hover:text-blue-600"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setStatus('ok');
        } catch {
          setStatus('请手动复制');
        }
        setTimeout(() => setStatus(''), 1600);
      }}
    >
      {status === 'ok' ? <Check size={17} /> : status || <Copy size={17} />}
    </button>
  );
}
export function Demo() {
  const [mode, setMode] = useState(0),
    [index, setIndex] = useState(0);
  const item = examples[index];
  return (
    <section
      className="mx-auto mt-10 max-w-[660px] text-sm"
      aria-label="交互示例"
    >
      <div className="mx-auto mb-4 flex w-fit rounded-full border border-white/80 bg-white/55 p-1 shadow-sm backdrop-blur-md">
        {modes.map(([name, Icon], i) => (
          <button
            key={name}
            aria-pressed={mode === i}
            className={`flex items-center gap-2 rounded-full px-3 py-2 font-medium sm:px-5 ${mode === i ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-blue-600'}`}
            onClick={() => setMode(i)}
          >
            <Icon size={16} className="hidden min-[375px]:block" />
            {name}
          </button>
        ))}
      </div>
      <div className="rounded-[26px] border border-white/90 bg-white/55 p-2 shadow-[0_30px_80px_-18px_#112f7070] backdrop-blur-xl">
        <div className="rounded-[19px] bg-[#f5f8ff] p-3 pt-0 text-left shadow-sm sm:p-4 sm:pt-0">
          <div className="grid h-12 grid-cols-3 items-center px-1">
            <div className="flex gap-1.5">
              <i className="size-3 rounded-full bg-[#ff605c]" />
              <i className="size-3 rounded-full bg-[#ffbd44]" />
              <i className="size-3 rounded-full bg-[#29c940]" />
            </div>
            <b className="text-center text-slate-600">Vadu</b>
            <button
              className="ml-auto flex items-center gap-1.5 text-xs text-blue-700"
              onClick={() => setIndex(1 - index)}
            >
              <RefreshCw size={14} />
              换个示例
            </button>
          </div>
          <motion.div
            aria-live="polite"
            key={`${mode}-${index}`}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="grid min-h-[330px] gap-2.5"
          >
            <div className="pane">
              <div className="mb-2 flex items-center gap-3 text-[13px] font-medium text-slate-500">
                英语 <ArrowRightLeft size={14} /> 简体中文
              </div>
              <p className="text-lg font-medium sm:text-xl">
                {mode === 1 ? item.word : item.source}
              </p>
            </div>
            {mode === 0 ? (
              item.translations.map((value, i) => (
                <div className="pane" key={value}>
                  <div className="mb-2 flex items-center gap-2 font-semibold">
                    {i ? (
                      <span className="text-2xl leading-5 text-orange-600">
                        ✳
                      </span>
                    ) : (
                      <Layers className="text-blue-600" size={20} />
                    )}
                    {i ? 'Claude' : 'DeepSeek'}
                    <CopyText value={value} />
                  </div>
                  <p className="text-base sm:text-lg">{value}</p>
                </div>
              ))
            ) : mode === 1 ? (
              <div className="pane space-y-3 text-base">
                <h3 className="text-xl font-bold">
                  {item.word}{' '}
                  <small className="font-normal text-slate-500">
                    {item.phonetic}
                  </small>
                </h3>
                <p>{item.meaning}</p>
                <div className="border-l-3 border-blue-300 pl-4">
                  <p>{item.sample}</p>
                  <p className="mt-1 text-slate-500">{item.cn}</p>
                </div>
              </div>
            ) : (
              <div className="pane space-y-4 text-base">
                <div className="flex flex-wrap items-center gap-2">
                  {item.parts.map((part, i) => (
                    <span key={part} className="contents">
                      {i === 2 && 'and'}
                      <span
                        className={`rounded-lg px-2 py-1 ${i % 2 ? 'bg-teal-50 text-teal-800' : 'bg-blue-50 text-blue-800'}`}
                      >
                        <small className="block">
                          {i % 2 ? '谓语' : '主语'}
                        </small>
                        {part}
                      </span>
                    </span>
                  ))}
                </div>
                <p>{item.note}</p>
                <p className="text-slate-500">{item.translations[0]}</p>
              </div>
            )}
          </motion.div>
        </div>
      </div>
    </section>
  );
}
