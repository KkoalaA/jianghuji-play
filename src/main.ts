import { getThemesBySpace } from './content/index.ts';
import { getStorageKey, loadSave } from './storage/save.ts';

const statusEl = document.getElementById('status');
const demoThemes = getThemesBySpace('demo');

try {
  const result = loadSave(window.localStorage, 'demo', demoThemes, Date.now());
  if (statusEl) {
    statusEl.textContent =
      `阶段 1 数据与存储层已就绪 · 试玩空间 ${getStorageKey('demo')}（状态：${result.status}，共 ${demoThemes.length} 卷）`;
  }
} catch {
  if (statusEl) {
    statusEl.textContent = '阶段 1 数据与存储层已就绪（当前浏览器未开放本地存储）';
  }
}
