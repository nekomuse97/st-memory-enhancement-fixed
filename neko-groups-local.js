// neko fixed.1：设置面板模块化▼分组 + 模块边框分隔 + 长说明断短句分行 + 预设思维链标签联动
// 只改显示层与 tableConfig 标签变量，不动填表数据逻辑。
const GROUPS = [
  ['当前表格', /当前表格|表格视图|前端表格|状态栏/],
  ['控制', /控制|插件开关|运行策略|填表行为|立即填表/],
  ['标签边界', /标签|CoT|Content|thinking|正文标签/],
  ['人格系统', /人格|Personality|大五|九型|荣格|MBTI/],
  ['填表总结', /填表|总结|整理|分步/],
  ['提示词注入', /提示词|注入|消息模板|模板.*提示/],
  ['模板导入导出', /导入|导出|模板|重置插件/],
  ['高级危险', /高级|删除|危险|调试|代理|自定义.*API/],
];
const style = document.createElement('style');
style.textContent = `
.neko-mem-group{border:1px solid var(--SmartThemeBorderColor,#555);border-radius:6px;margin:8px 0;padding:0;background:var(--SmartThemeBlurTintColor,transparent)}
.neko-mem-group>summary{cursor:pointer;padding:8px 10px;font-weight:700;list-style:none}
.neko-mem-group>summary::-webkit-details-marker{display:none}
.neko-mem-group>summary::before{content:'▶ '}
.neko-mem-group[open]>summary::before{content:'▼ '}
.neko-mem-group>.neko-mem-body{border-top:1px solid var(--SmartThemeBorderColor,#555);padding:8px 10px}
.neko-mem-line{display:block;line-height:1.6;margin:2px 0}
.neko-param-value{border:1px solid var(--SmartThemeQuoteColor,#7fd4ff);border-radius:4px;padding:0 6px;margin:0 2px;box-shadow:0 0 6px var(--SmartThemeQuoteColor,#7fd4ff);font-weight:700;white-space:nowrap}
@media (max-width:600px){.neko-mem-group{margin:6px 0}.neko-mem-group>.neko-mem-body{padding:6px 8px}}
`;
document.head.appendChild(style);

// 长句断短句：一行一信息（按句号/分号/逗号长段切分，只改显示文本节点）
function splitLongText(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const n of nodes) {
    const t = n.textContent;
    if (!t || t.length < 25 || !/[。；]/.test(t)) continue;
    if (n.parentElement?.closest('textarea,input,code,pre,summary')) continue;
    const parts = t.split(/(?<=[。；])/).map(s => s.trim()).filter(Boolean);
    if (parts.length < 2) continue;
    const frag = document.createDocumentFragment();
    for (const p of parts) {
      const s = document.createElement('span');
      s.className = 'neko-mem-line';
      s.textContent = p;
      frag.appendChild(s);
    }
    n.replaceWith(frag);
  }
}

function groupSettings() {
  const root = document.querySelector('#memory_enhancement_settings_inline_drawer_content');
  if (!root || root.dataset.nekoGrouped) return false;
  const heads = [...root.querySelectorAll('h4')];
  if (!heads.length) return false;
  root.dataset.nekoGrouped = '1';
  // 按 h4 切段，归入八组 details，模块边框分隔
  const buckets = new Map(GROUPS.map(([name]) => [name, []]));
  for (const h of heads) {
    const seg = [h];
    let el = h.nextElementSibling;
    while (el && el.tagName !== 'H4') { seg.push(el); el = el.nextElementSibling; }
    const label = h.textContent || '';
    const g = GROUPS.find(([, re]) => re.test(label))?.[0] || '控制';
    buckets.get(g).push(seg);
  }
  const frag = document.createDocumentFragment();
  let first = true;
  for (const [name] of GROUPS) {
    const segs = buckets.get(name);
    if (!segs.length) continue;
    const d = document.createElement('details');
    d.className = 'neko-mem-group';
    if (first) { d.open = true; first = false; }
    const s = document.createElement('summary');
    s.textContent = name;
    const body = document.createElement('div');
    body.className = 'neko-mem-body';
    for (const seg of segs) for (const el of seg) body.appendChild(el);
    d.append(s, body);
    frag.appendChild(d);
  }
  root.appendChild(frag);
  splitLongText(root);
  highlightValues(root);
  return true;
}

// 预设联动：扫当前预设 prompts 私有思维链标签，写 tableConfig 标签边界聊天变量
function syncPresetTags() {
  try {
    const ctx = window.SillyTavern?.getContext?.();
    const prompts = ctx?.chatCompletionSettings?.prompts || [];
    const text = prompts.map(p => p.content || '').join('\n');
    const tags = [...new Set([...text.matchAll(/<((?:ta|thinking|think)[a-z_]*)\b[^>]*>/g)].map(m => m[1]))];
    const cot = tags.filter(t => t.startsWith('ta_') || t === 'thinking' || t === 'think');
    if (!cot.length || !ctx?.variables?.local) return { tags, written: false };
    const begin = `<${cot[0]}>`;
    const end = `</${cot[0]}>`;
    const cur = ctx.variables.local.get('tableConfigCoTBegin');
    if (cur !== begin) {
      ctx.variables.local.set('tableConfigCoTBegin', begin);
      ctx.variables.local.set('tableConfigCoTEnd', end);
      ctx.variables.local.set('tableConfigPresetTags', cot.join(','));
      console.log('[neko-mem] 预设标签联动', begin, cot);
    }
    return { tags: cot, written: true, begin };
  } catch (e) { console.warn('[neko-mem] 联动失败', e); return { written: false }; }
}

let tries = 0;
const timer = setInterval(() => {
  const done = groupSettings();
  syncPresetTags();
  if (done || ++tries > 40) clearInterval(timer);
}, 500);
// 换预设自动跟：监听预设下拉变化
document.addEventListener('change', e => {
  if (/preset/i.test(e.target?.id || '')) setTimeout(syncPresetTags, 800);
}, true);

// 参数值单独外发光高亮：一眼看到当前值
const VALUE_RE = /(tableConfig\w+\s*:\s*)(\S+)|(?<![\w-])(YYYY-MM-DD|星期X|hh:mm|none|<[a-z_]+>|<\/[a-z_]+>)(?![\w-])/g;
function highlightValues(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  let count = 0;
  for (const n of nodes) {
    const t = n.textContent;
    if (!t || n.parentElement?.closest('textarea,input,code,pre,.neko-param-value')) continue;
    if (!/tableConfig|YYYY-MM-DD|星期X|hh:mm/.test(t)) continue;
    const frag = document.createDocumentFragment();
    let last = 0, m;
    VALUE_RE.lastIndex = 0;
    while ((m = VALUE_RE.exec(t))) {
      const val = m[2] || m[3];
      if (!val) continue;
      const valStart = m.index + m[0].indexOf(val);
      frag.appendChild(document.createTextNode(t.slice(last, valStart)));
      const s = document.createElement('span');
      s.className = 'neko-param-value';
      s.textContent = val.trim();
      frag.appendChild(s);
      last = valStart + val.length;
      count++;
    }
    if (count && last) { frag.appendChild(document.createTextNode(t.slice(last))); n.replaceWith(frag); }
  }
  return count;
}
window.__nekoMem = { groupSettings, syncPresetTags, splitLongText, highlightValues };

