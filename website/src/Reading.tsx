import { ArrowRight, Download } from 'lucide-react';
import Markdown from 'react-markdown';
import { Link, NavLink, useParams } from 'react-router-dom';
import remarkGfm from 'remark-gfm';

import changelog from '../../CHANGELOG.md?raw';
import install from '../../docs/installation.md?raw';
import privacy from '../../docs/privacy.md?raw';
import readme from '../../README.md?raw';
import { releases, repo } from './links';

// 按二级标题提取面向用户的章节，保留内部三级标题。
const sections = readme.replaceAll('\r\n', '\n').split(/^## /m);
function chapter(slug: string, title: string) {
  const content = sections.find((section) => section.startsWith(title + '\n'));
  if (!content) throw new Error(`README 缺少章节 ${title}`);
  return { slug, title, content: '# ' + content };
}
const pages = [
  chapter('start', '第一次翻译'),
  { slug: 'install', title: '安装与更新', content: install },
  chapter('input', '其他输入方式'),
  chapter('dictionary', '单词词典'),
  chapter('sentence', '长难句分析'),
  chapter('window', '浮窗与设置'),
  chapter('backup', '备份恢复'),
  { slug: 'privacy', title: '数据与隐私', content: privacy },
];
const localLinks: Record<string, string> = {
  'privacy.md': 'privacy',
  'docs/privacy.md': 'privacy',
  'docs/installation.md': 'install',
  '../README.md#第一次翻译': 'start',
};
export default function Reading({ changes = false }: { changes?: boolean }) {
  const { slug = 'start' } = useParams();
  const current = pages.find((page) => page.slug === slug);
  const next = pages[pages.findIndex((page) => page.slug === slug) + 1];
  return (
    <main className="mx-auto grid min-h-[75vh] max-w-6xl items-start gap-10 px-6 py-10 md:grid-cols-[210px_minmax(0,1fr)] md:gap-16 md:py-16">
      <aside className="md:sticky md:top-10">
        <div className="eyebrow">{changes ? '版本记录' : '使用文档'}</div>
        {changes ? (
          <a className="more" href={releases}>
            GitHub Releases ↗
          </a>
        ) : (
          <div className="flex flex-wrap gap-1 md:flex-col">
            {pages.map((page) => (
              <NavLink
                className={`rounded-lg px-3 py-2 text-sm hover:text-blue-700 ${page === current ? 'bg-blue-50 font-semibold text-blue-700' : 'text-slate-600'}`}
                key={page.slug}
                to={'/docs/' + page.slug}
              >
                {page.title}
              </NavLink>
            ))}
          </div>
        )}
      </aside>
      <article className="prose max-w-3xl min-w-0">
        {!changes && slug === 'install' && (
          <a href={releases} className="cta mb-6">
            <Download size={18} />
            前往 GitHub Releases 下载
          </a>
        )}
        <Markdown
          remarkPlugins={[remarkGfm]}
          components={{
            a: ({ href = '', children }) => {
              if (localLinks[href])
                return <Link to={'/docs/' + localLinks[href]}>{children}</Link>;
              const url = /^https?:/.test(href)
                ? href
                : repo + '/blob/main/' + href.replace(/^\.\.\//, '');
              return <a href={url}>{children}</a>;
            },
            table: ({ children }) => (
              <div className="overflow-auto">
                <table>{children}</table>
              </div>
            ),
          }}
        >
          {changes ? changelog : (current?.content ?? '# 未找到文档')}
        </Markdown>
        {!changes && next && (
          <Link to={'/docs/' + next.slug} className="more mt-8">
            下一篇 · {next.title}
            <ArrowRight size={16} />
          </Link>
        )}
        {changes && (
          <Link className="more mt-6" to="/docs/install">
            安装与更新 <ArrowRight size={16} />
          </Link>
        )}
      </article>
    </main>
  );
}
