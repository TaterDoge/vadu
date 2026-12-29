import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Download,
  List,
} from 'lucide-react';
import Markdown from 'react-markdown';
import { Link, useParams } from 'react-router-dom';
import remarkGfm from 'remark-gfm';

import changelog from '../../CHANGELOG.md?raw';
import install from '../../docs/installation.md?raw';
import privacy from '../../docs/privacy.md?raw';
import readme from '../../README.md?raw';
import { installerFiles, releases, repo } from './links';

// 按二级标题提取面向用户的章节，保留内部三级标题。
const sections = readme.replaceAll('\r\n', '\n').split(/^## /m);
function chapter(slug: string, title: string) {
  const content = sections.find((section) => section.startsWith(title + '\n'));
  if (!content) throw new Error(`README 缺少章节 ${title}`);
  return { slug, title, content: '# ' + content.replace(/^### /gm, '## ') };
}
const groups = [
  {
    title: '快速上手',
    pages: [
      { slug: 'install', title: '安装与更新', content: install },
      chapter('start', '第一次翻译'),
    ],
  },
  {
    title: '翻译与学习',
    pages: [
      chapter('input', '其他输入方式'),
      chapter('dictionary', '单词词典'),
      chapter('sentence', '长难句分析'),
    ],
  },
  {
    title: '偏好与数据',
    pages: [
      chapter('window', '浮窗与设置'),
      chapter('backup', '备份恢复'),
      { slug: 'privacy', title: '数据与隐私', content: privacy },
    ],
  },
];
const pages = groups.flatMap((group) => group.pages);

function Chapters({ slug }: { slug: string }) {
  return (
    <nav aria-label="使用文档" className="chapters">
      {groups.map((group) => (
        <div key={group.title}>
          <p>{group.title}</p>
          {group.pages.map((page) => (
            <Link
              key={page.slug}
              aria-current={page.slug === slug ? 'page' : undefined}
              to={'/docs/' + page.slug}
            >
              {page.title}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}

const localLinks: Record<string, string> = {
  'privacy.md': 'privacy',
  'docs/privacy.md': 'privacy',
  'docs/installation.md': 'install',
  '../README.md#第一次翻译': 'start',
};
export default function Reading({ changes = false }: { changes?: boolean }) {
  const { slug = 'start' } = useParams();
  const index = pages.findIndex((page) => page.slug === slug);
  const current = pages[index];
  const previous = pages[index - 1];
  const next = current && pages[index + 1];
  return (
    <main className={`reading ${changes ? '' : 'guide'}`}>
      {changes ? (
        <aside>
          <div className="eyebrow">更新日志</div>
          <a className="more" href={releases}>
            GitHub Releases ↗
          </a>
        </aside>
      ) : (
        <aside>
          <div className="hidden md:block">
            <Chapters slug={slug} />
          </div>
          <details key={slug} className="group md:hidden">
            <summary>
              <List size="1.0625rem" /> 文档目录
              <ChevronDown
                size="1rem"
                className="ml-auto group-open:rotate-180"
              />
            </summary>
            <Chapters slug={slug} />
          </details>
        </aside>
      )}
      <div className="min-w-0">
        <article className="prose">
          <Markdown
            remarkPlugins={[remarkGfm]}
            components={{
              a: ({ href = '', children }) => {
                if (href === 'https://taterdoge.github.io/vadu/')
                  return <Link to="/">{children}</Link>;
                if (localLinks[href])
                  return (
                    <Link to={'/docs/' + localLinks[href]}>{children}</Link>
                  );
                const url = /^https?:/.test(href)
                  ? href
                  : repo + '/blob/main/' + href.replace(/^\.\.\//, '');
                return <a href={url}>{children}</a>;
              },
              code: ({ children, className }) => {
                if (
                  !changes &&
                  slug === 'install' &&
                  typeof children === 'string' &&
                  installerFiles.has(children)
                ) {
                  return (
                    <a
                      className="installer"
                      href={`${releases}/latest/download/${children}`}
                    >
                      <Download size="0.875rem" aria-hidden="true" />
                      {children}
                    </a>
                  );
                }
                return <code className={className}>{children}</code>;
              },
              table: ({ children }) => (
                <div className="table-scroll">
                  <table>{children}</table>
                </div>
              ),
            }}
          >
            {changes ? changelog : (current?.content ?? '# 未找到文档')}
          </Markdown>
        </article>
        {changes ? (
          <Link className="more mt-6" to="/docs/install">
            安装与更新 <ArrowRight size="1rem" />
          </Link>
        ) : (
          <nav aria-label="章节翻页" className="pager">
            {previous && (
              <Link to={'/docs/' + previous.slug}>
                <span>
                  <ArrowLeft size="0.875rem" /> 上一篇
                </span>
                {previous.title}
              </Link>
            )}
            {next && (
              <Link className="ml-auto text-right" to={'/docs/' + next.slug}>
                <span className="justify-end">
                  下一篇 <ArrowRight size="0.875rem" />
                </span>
                {next.title}
              </Link>
            )}
            {!current && <Link to="/docs">返回使用文档</Link>}
          </nav>
        )}
      </div>
    </main>
  );
}
