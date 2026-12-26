// neko fixed.3：设置面板模块化▼分组 + 模块边框分隔 + 长说明断短句分行 + 预设思维链标签联动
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


// ===== fixed.3 人格翻译（样本定版）=====
// 性格格直接夺舍紧凑翻译，右上角橙色↔切原文/翻译。检测到哪套翻哪套：
// 大五 O中/C中/E高/A高/N中 → 开放:中,尽责:中, / 外向:高,宜人:高, / 神经质:中
// 荣格/九型/MBTI 同款紧凑进格。无模块、无展开、无说明书、无双行对照。只改显示不改数据。
const P_BIG5 = { O: '开放', C: '尽责', E: '外向', A: '宜人', N: '神经质'};
const P_ENNEA = { 1: '改革', 2: '助人', 3: '成就', 4: '浪漫', 5: '观察', 6: '忠诚', 7: '享乐', 8: '挑战', 9: '和平'};
const P_JF = { S: '知觉', N: '直觉', T: '思维', F: '情感'}, P_JA = { i: '内倾', e: '外倾'};
const P_MBTI = [{ E: '外向', I: '内向'}, { S: '实感', N: '直觉'}, { T: '思考', F: '情感'}, { J: '判断', P: '感知'}];
const pStyle = document.createElement('style');
pStyle.textContent = `
.neko-pers{position:relative;box-sizing:border-box;max-width:100%;padding-right:22px}
.neko-pers-toggle{position:absolute;top:0;right:0;border:0;background:transparent;color:#f59e0b;font-size:1.15em;font-weight:700;cursor:pointer;padding:0 2px;line-height:1.2}
.neko-pers-toggle:focus-visible{outline:1px solid #f59e0b;outline-offset:1px}
.neko-pers-text{white-space:pre-line;word-break:break-word;line-height:1.5}`;
document.head.appendChild(pStyle);

// 每两个一项一行，行尾带逗号（最后一项不带），照样本断句
function pCompact(items) {
const lines = [];
for (let i = 0; i < items.length; i += 2) {
const pair = items.slice(i, i + 2);
lines.push(pair.join(',') + (i + 2 < items.length? ',': ''));
}
return lines.join('\n');
}

function pParse(text) {
const out = [];
let m;
// 大五：O中/C中/E高/A高/N中（水平只取一次，防 O高高 重复）
const reB = /(?<![A-Za-z])(?:[OCEAN]\s*[:：]?\s*(?:极高|极低|高|中|低)(?:\s*[/、,，;；]\s*)?){3,5}(?![A-Za-z])/g;
while ((m = reB.exec(text))) {
const parts = [...m[0].matchAll(/([OCEAN])\s*[:：]?\s*(极高|极低|高|中|低)/g)];
const seen = new Set();
const items = [];
for (const [, t, l] of parts) {
if (seen.has(t)) continue;
seen.add(t);
items.push(P_BIG5[t] + ':' + l);
}
if (items.length >= 3) out.push({ type: 'big5', code: m[0], index: m.index, text: pCompact(items)});
}
// 九型：793_7w8 → 主型7享乐,次型9和平, / 末型3成就,翼型8挑战
const reE = /(?<![0-9A-Za-z])([1-9])([1-9])([1-9])_([1-9])w([1-9])(?![0-9A-Za-z])/g;
while ((m = reE.exec(text))) {
const [, a, b, c,, w] = m;
out.push({ type: 'ennea', code: m[0], index: m.index, text: pCompact(['主型' + a + P_ENNEA[a], '次型' + b + P_ENNEA[b], '末型' + c + P_ENNEA[c], '翼型' + w + P_ENNEA[w]])});
}
// 荣格：Ne/Fi/Te/Si → 外倾直觉,内倾情感, / 外倾思维,内倾知觉
const reJ = /(?<![A-Za-z])([SNTF][ie])(?:\s*[/、,，]\s*([SNTF][ie])){3}(?![A-Za-z])/g;
while ((m = reJ.exec(text))) {
const parts = [...m[0].matchAll(/([SNTF])([ie])/g)];
out.push({ type: 'jung', code: m[0], index: m.index, text: pCompact(parts.map(([, f, a]) => P_JA[a] + P_JF[f]))});
}
// MBTI：ENFP → 外向,直觉, / 情感,感知
const reM = /(?<![A-Za-z])([EI][SN][TF][JP])(?![A-Za-z])/g;
while ((m = reM.exec(text))) {
const code = m[1];
out.push({ type: 'mbti', code, index: m.index, text: pCompact([...code].map((ch, i) => P_MBTI[i][ch]))});
}
return out.sort((x, y) => x.index - y.index);
}

function pCurrentType() {
try {
const v = window.SillyTavern?.getContext?.()?.variables?.local?.get?.('tableConfigCharacterPersonalityName');
const t = String(v || '');
if (/大五/.test(t)) return 'big5';
if (/荣格/.test(t)) return 'jung';
if (/九型|Tritype/i.test(t)) return 'ennea';
if (/MBTI/i.test(t)) return 'mbti';
} catch (e) {}
return null;
}

function pTransform(cell) {
if (cell.dataset.nekoPers) return false;
const text = (cell.textContent || '').trim();
if (!text || text.length > 300) return false;
const codes = pParse(text);
if (!codes.length) return false;
// 只夺舍纯人格代码格：去掉代码与分隔/标签后剩太多正文就不动，防吞正文
let residual = text;
for (const c of codes) residual = residual.replace(c.code, ' ');
residual = residual.replace(/大五人格|九型人格|荣格八维|MBTI|大五|九型|荣格|性格|人格|[\s/、,，;；:：|｜()（）\[\]<>《》_-]/g, '');
if (residual.length > 4) return false;
// 当前系统排最前，其余检测到的同款紧凑跟在后面，不加模块标题
const cur = pCurrentType();
const ordered = cur? [...codes.filter(c => c.type === cur),...codes.filter(c => c.type!== cur)]: codes;
const translated = ordered.map(c => c.text).join('\n');
cell.dataset.nekoPers = '1';
cell.dataset.nekoPersOrig = text;
const wrap = document.createElement('div');
wrap.className = 'neko-pers';
wrap.dataset.mode = 'trans';
const btn = document.createElement('button');
btn.type = 'button';
btn.className = 'neko-pers-toggle';
btn.textContent = '↔';
btn.title = '切原文/翻译';
btn.setAttribute('aria-label', '切原文/翻译');
const body = document.createElement('span');
body.className = 'neko-pers-text';
body.textContent = translated;
btn.addEventListener('click', e => {
e.stopPropagation();
const toOrig = wrap.dataset.mode === 'trans';
wrap.dataset.mode = toOrig? 'orig': 'trans';
body.textContent = toOrig? text: translated;
});
wrap.append(btn, body);
cell.textContent = '';
cell.appendChild(wrap);
return true;
}

function pScan() {
if (document.hidden) return 0;
let n = 0;
document.querySelectorAll('.tableDom td,.sheet-table td,.table-preview-bar td,table td').forEach(td => {
try { if (pTransform(td)) n++;} catch (e) {}
});
return n;
}
let pDeb = null;
const pObs = new MutationObserver(() => { clearTimeout(pDeb); pDeb = setTimeout(pScan, 400);});
pObs.observe(document.body, { childList: true, subtree: true});
setInterval(pScan, 10000);
setTimeout(pScan, 600);
window.__nekoMemPersonality = { pParse, pCompact, pScan};
