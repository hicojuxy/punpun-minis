// 黑夜护眼模式：默认记住玩家选择，首次打开跟随系统深色偏好；Node 测试环境下无 DOM 也能安全导入
import { store } from './store.js';

let dark = false;
const saved = store.get('theme', '');
if (saved === 'dark' || saved === 'light') {
  dark = saved === 'dark';
} else if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
  dark = true;
}

export const isDark = () => dark;

export function applyTheme(next = dark) {
  dark = Boolean(next);
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#141b18' : '#f4f1e8');
  }
  return dark;
}

export function toggleTheme() {
  const next = !dark;
  store.set('theme', next ? 'dark' : 'light');
  return applyTheme(next);
}
