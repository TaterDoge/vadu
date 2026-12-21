import { ArrowUpRight, Menu, X } from 'lucide-react';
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

import { Home } from './Home';
import { repo } from './links';
import './style.css';

const Reading = lazy(() => import('./Reading'));
function Brand() {
  return (
    <Link
      to="/"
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
    document.title = `Vadu · ${pathname === '/' ? '多模型桌面翻译' : pathname === '/changelog' ? '更新日志' : '使用文档'}`;
  }, [pathname]);
  return (
    <header className="relative z-20 mx-auto flex h-20 max-w-6xl items-center justify-between px-5">
      <Brand />
      <nav
        className={`${open ? 'flex' : 'hidden'} absolute inset-x-4 top-18 flex-col gap-6 rounded-2xl bg-white p-6 text-[15px] font-medium shadow-lg md:static md:flex md:flex-row md:items-center md:gap-9 md:bg-transparent md:p-0 md:shadow-none`}
        onClick={() => setOpen(false)}
      >
        <NavLink to="/">首页</NavLink>
        <NavLink to="/docs">使用文档</NavLink>
        <NavLink to="/changelog">更新日志</NavLink>
        <a className="flex items-center gap-1" href={repo}>
          GitHub <ArrowUpRight size={16} />
        </a>
      </nav>
      <div className="flex items-center gap-4">
        <Link
          className="rounded-full bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          to="/docs/install"
        >
          下载安装
        </Link>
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
      <footer className="mx-auto flex max-w-6xl flex-wrap items-center gap-6 border-t border-slate-200 px-6 py-10 text-sm text-slate-600">
        <Brand />
        <span className="mr-auto">MIT License</span>
        <Link to="/docs/privacy">隐私说明</Link>
        <a href={repo + '/issues'}>问题反馈</a>
        <a href={repo}>GitHub ↗</a>
      </footer>
    </MotionConfig>
  );
}
createRoot(document.getElementById('root')!).render(
  <HashRouter>
    <App />
  </HashRouter>,
);
