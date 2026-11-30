/** 练习记录: 存在浏览器 localStorage, 记录页读取展示 */
import type { PracticeEntry } from './types.js';

const KEY = 'luogu-practice-log';

export function listEntries(): PracticeEntry[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as PracticeEntry[]) : [];
  } catch {
    return [];
  }
}

export function addEntry(entry: PracticeEntry): void {
  const all = listEntries();
  all.unshift(entry);
  try { localStorage.setItem(KEY, JSON.stringify(all.slice(0, 200))); } catch { /* 存储满则放弃 */ }
}

export function clearEntries(): void {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}
