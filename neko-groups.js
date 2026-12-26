// 加载壳：优先拉自己仓库最新 neko 模块，失败回退内置（免刷新热更）
const REMOTE = 'https://raw.githubusercontent.com/nekomuse97/st-memory-enhancement-fixed/main/neko-groups-local.js';
try { await import(REMOTE + '?t=' + Date.now()); }
catch (e) { console.warn('[记忆增强fixed] 远程模块失败，回退内置', e); await import('./neko-groups-local.js'); }
