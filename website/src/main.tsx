import { Menu, X } from 'lucide-react';
import { MotionConfig } from 'motion/react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  HashRouter,
  Link,
  NavLink,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';

import { DownloadPage } from './DownloadPage';
import { Home } from './Home';
import { repo } from './links';
import './style.css';

const Reading = lazy(() => import('./Reading'));
function Brand({ onClick }: { onClick?: () => void }) {
  return (
    <Link
      to="/"
      onClick={onClick}
      data-type="text"
      className="flex items-center gap-2 text-2xl font-bold tracking-tight"
    >
      <img src="./vadu-transparent.png" width="48" alt="" />
      Vadu
    </Link>
  );
}
function Header() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => {
    setOpen(false);
    window.scrollTo(0, 0);
    const titles: Record<string, string> = {
      '/': '多模型桌面翻译',
      '/download': '下载安装',
      '/changelog': '更新日志',
    };
    document.title = `Vadu · ${titles[pathname] ?? '使用文档'}`;
  }, [pathname]);
  return (
    <header
      data-section="header"
      data-intro
      className="relative z-20 mx-auto flex h-20 max-w-7xl items-center justify-between px-5"
    >
      <Brand onClick={() => setOpen(false)} />
      <div className="flex items-center gap-5 text-[15px] text-slate-600 md:gap-6">
        <NavLink
          className="hover:text-blue-700 aria-[current=page]:text-blue-700"
          data-type="text"
          to="/download"
          onClick={() => setOpen(false)}
        >
          下载安装
        </NavLink>
        <nav
          className={`${open ? 'flex' : 'hidden'} absolute inset-x-4 top-18 flex-col gap-6 rounded-2xl bg-white p-6 shadow-lg md:static md:flex md:flex-row md:items-center md:bg-transparent md:p-0 md:shadow-none`}
          onClick={() => setOpen(false)}
        >
          <NavLink data-type="text" to="/docs">
            使用文档
          </NavLink>
          <NavLink data-type="text" to="/changelog">
            更新日志
          </NavLink>
          <a
            data-type="text"
            className="flex items-center gap-2 md:border-l md:border-slate-300 md:pl-6"
            href={repo}
            aria-label="GitHub"
          >
            <svg
              aria-hidden="true"
              width="20"
              height="20"
              viewBox="0 0 16 16"
              fill="currentColor"
            >
              <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82A7.42 7.42 0 0 1 8 3.86c.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
            </svg>
            <span className="md:hidden">GitHub</span>
          </a>
        </nav>
        <button
          className="md:hidden"
          aria-label="切换导航"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  );
}
function App() {
  return (
    <MotionConfig reducedMotion="user">
      <Header />
      <Suspense
        fallback={<p className="min-h-screen p-20 text-center">正在加载…</p>}
      >
        <Routes>
          <Route index element={<Home />} />
          <Route path="/download" element={<DownloadPage />} />
          <Route path="/docs/:slug?" element={<Reading />} />
          <Route path="/changelog" element={<Reading changes />} />
          <Route
            path="*"
            element={
              <main className="p-24 text-center">
                找不到页面，<Link to="/">返回首页</Link>
              </main>
            }
          />
        </Routes>
      </Suspense>
      <footer
        data-section="footer"
        className="mx-auto flex max-w-6xl flex-wrap items-center gap-6 px-6 py-10 text-sm text-slate-600"
      >
        <Brand />
        <span data-type="text" className="mr-auto">
          MIT License
        </span>
        <Link data-type="text" to="/docs/privacy">
          隐私说明
        </Link>
        <a data-type="text" href={repo + '/issues'}>
          问题反馈
        </a>
        <a data-type="text" href={repo}>
          GitHub ↗
        </a>
      </footer>
    </MotionConfig>
  );
}
createRoot(document.getElementById('root')!).render(
  <HashRouter>
    <App />
  </HashRouter>,
);
