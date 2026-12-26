// neko fixed.2：设置面板模块化▼分组 + 模块边框分隔 + 长说明断短句分行 + 预设思维链标签联动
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


// ===== fixed.2 人格翻译并入插件（不再单独脚本）=====
// 性格格默认只显当前系统翻译，非当前模块隐藏不占位；↔切原文/翻译；
// 点格展开双行多列对照（上原文下翻译）+说明书折叠；一项一行边框对齐。只改显示不改数据。
const P_BIG5 = { O:['经验开放性','创新/好奇','一致/谨慎'], C:['尽责性','高效/有序','奢侈/粗心'], E:['外向性','开朗/活力','独处/矜持'], A:['亲和性','友善/同情','批判/挑剔'], N:['神经质','敏感/紧张','坚韧/自信'] };
const P_ENNEA = {1:'改革者',2:'助人者',3:'成就者',4:'浪漫者',5:'观察者',6:'忠诚者',7:'享乐者',8:'挑战者',9:'和平者'};
const P_ZONE = {2:'心区',3:'心区',4:'心区',5:'脑区',6:'脑区',7:'脑区',8:'腹区',9:'腹区',1:'腹区'};
const P_JF = {S:'知觉',N:'直觉',T:'思维',F:'情感'}, P_JA = {i:'内倾',e:'外倾'}, P_JPOS = ['主导','辅助','第三','劣势'];
const P_MBTI = [{E:'外向',I:'内向'},{S:'实感',N:'直觉'},{T:'思考',F:'情感'},{J:'判断',P:'感知'}];
const P_NAME = {big5:'大五人格',ennea:'九型人格',jung:'荣格八维',mbti:'MBTI'};
const pStyle = document.createElement('style');
pStyle.textContent = `
.neko-pers{position:relative;box-sizing:border-box;max-width:100%;border:1px solid var(--SmartThemeBorderColor,#555);border-radius:4px;padding:6px 26px 6px 8px;cursor:pointer}
.neko-pers-toggle{position:absolute;top:2px;right:2px;border:1px solid var(--SmartThemeBorderColor,#555);background:var(--SmartThemeBlurTintColor,transparent);color:inherit;border-radius:4px;cursor:pointer;padding:0 5px;line-height:1.5;box-shadow:0 0 4px var(--SmartThemeQuoteColor,#7fd4ff)}
.neko-pers-line{display:block;line-height:1.6;white-space:nowrap}
.neko-pers-expand{display:none;margin-top:6px}
.neko-pers.open .neko-pers-expand{display:block}
.neko-pers-grid{display:grid;gap:0;border:1px solid var(--SmartThemeBorderColor,#555);margin:4px 0}
.neko-pers-grid>div{border-right:1px solid var(--SmartThemeBorderColor,#555);border-bottom:1px solid var(--SmartThemeBorderColor,#555);padding:2px 6px;text-align:center;white-space:normal;word-break:break-all;min-width:0}
.neko-pers-mod{border:1px solid var(--SmartThemeBorderColor,#555);border-radius:4px;margin:4px 0;padding:0 8px}
.neko-pers-mod>summary{cursor:pointer;padding:4px 0;font-weight:700}
.neko-pers-manual{border-top:1px dashed var(--SmartThemeBorderColor,#555);margin-top:4px;padding-top:2px}
.neko-pers-manual>summary{cursor:pointer;opacity:.85}
@media(max-width:600px){.neko-pers-line{white-space:normal}.neko-pers-grid>div{padding:2px 3px;font-size:.92em}}`;
document.head.appendChild(pStyle);

function pParse(text){
  const out=[]; const taken=[];
  const push=(type,code,items,manual)=>{out.push({type,code,items,manual});};
  let m;
  const reB=/(?<![A-Za-z])(?:[OCEAN](?:极高|极低|高|中|低)(?:\s*[/、,，]\s*)?){3,5}(?![A-Za-z])/g;
  while((m=reB.exec(text))){const parts=[...m[0].matchAll(/([OCEAN])(极高|极低|高|中|低)/g)];
    push('big5',m[0],parts.map(([c,t,l])=>[c+l,P_BIG5[t][0]+':'+l]),
      parts.map(([c,t,l])=>`${c}=${P_BIG5[t][0]}·${l}${l==='中'?'':`（${l.includes('高')?P_BIG5[t][1]:P_BIG5[t][2]}）`}`).join('｜'));taken.push(m.index);}
  const reE=/(?<![0-9A-Za-z])([1-9])([1-9])([1-9])_([1-9])w([1-9])(?![0-9A-Za-z])/g;
  while((m=reE.exec(text))){const[,a,b,c,,w]=m;
    push('ennea',m[0],[[ '主型'+a,P_ENNEA[a]],['次型'+b,P_ENNEA[b]],['末型'+c,P_ENNEA[c]],['翼型'+w,P_ENNEA[w]]],
      `主型${a}${P_ENNEA[a]}（${P_ZONE[a]}）｜次型${b}${P_ENNEA[b]}（${P_ZONE[b]}）｜末型${c}${P_ENNEA[c]}（${P_ZONE[c]}）｜翼型${w}${P_ENNEA[w]}`);}
  const reJ=/(?<![A-Za-z])([SNTF][ie])(?:\s*\/\s*([SNTF][ie])){3}(?![A-Za-z])/g;
  while((m=reJ.exec(text))){const parts=m[0].split('/').map(s=>s.trim());
    push('jung',m[0],parts.map((p,i)=>[p,P_JPOS[i]+':'+P_JA[p[1]]+P_JF[p[0]]]),
      parts.map((p,i)=>`${P_JPOS[i]}${p}=${P_JA[p[1]]}${P_JF[p[0]]}`).join('｜'));}
  const reM=/(?<![A-Za-z])([EI][SN][TF][JP])(?![A-Za-z])/g;
  while((m=reM.exec(text))){const code=m[1];
    push('mbti',code,[...code].map((ch,i)=>[ch,P_MBTI[i][ch]]),[...code].map((ch,i)=>`${ch}${P_MBTI[i][ch]}`).join('·'));}
  return out;
}
function pCurrent(codes){
  try{
    const v=window.SillyTavern?.getContext?.()?.variables?.local?.get?.('tableConfigCharacterPersonalityName');
    const t=String(v||'');
    if(/大五/.test(t))return'big5'; if(/荣格/.test(t))return'jung';
    if(/九型|Tritype/i.test(t))return'ennea'; if(/MBTI/i.test(t))return'mbti';
  }catch(e){}
  const txt=document.body?.textContent||'';
  const mm=txt.match(/tableConfigCharacterPersonalityName\s*[:：]\s*([^\n\r]{0,30})/);
  if(mm){if(/大五/.test(mm[1]))return'big5';if(/荣格/.test(mm[1]))return'jung';if(/九型/.test(mm[1]))return'ennea';if(/MBTI/i.test(mm[1]))return'mbti';}
  return codes[0]?.type||'big5';
}
function pGrid(entry){
  const g=document.createElement('div');g.className='neko-pers-grid';
  g.style.gridTemplateColumns=`repeat(${entry.items.length},minmax(0,1fr))`;
  for(const [code] of entry.items){const d=document.createElement('div');d.textContent=code;g.appendChild(d);}
  for(const [,trans] of entry.items){const d=document.createElement('div');d.textContent=trans;g.appendChild(d);}
  return g;
}
function pTransform(cell){
  if(cell.dataset.nekoPers)return false;
  const text=(cell.textContent||'').trim();
  if(!text||text.length>300)return false;
  const codes=pParse(text);
  if(!codes.length)return false;
  const current=pCurrent(codes);
  const cur=codes.find(c=>c.type===current)||codes[0];
  cell.dataset.nekoPers='1'; cell.dataset.nekoPersOrig=text;
  const wrap=document.createElement('div');wrap.className='neko-pers';wrap.dataset.mode='trans';
  const btn=document.createElement('button');btn.type='button';btn.className='neko-pers-toggle';btn.textContent='↔';
  btn.title='切原文/翻译';btn.setAttribute('aria-label','切原文/翻译');
  const main=document.createElement('div');main.className='neko-pers-main';
  for(const [,trans] of cur.items){const s=document.createElement('span');s.className='neko-pers-line';s.textContent=trans;main.appendChild(s);}
  const orig=document.createElement('div');orig.className='neko-pers-orig';orig.style.display='none';orig.textContent=text;
  const expand=document.createElement('div');expand.className='neko-pers-expand';
  const curMod=document.createElement('div');curMod.className='neko-pers-mod';
  const curTitle=document.createElement('div');curTitle.textContent=P_NAME[cur.type]+' 对照';curTitle.style.fontWeight='700';
  curMod.append(curTitle,pGrid(cur));expand.appendChild(curMod);
  for(const c of codes.filter(x=>x.type!==cur.type)){
    const d=document.createElement('details');d.className='neko-pers-mod';
    const s=document.createElement('summary');s.textContent=P_NAME[c.type];
    d.append(s,pGrid(c));expand.appendChild(d);
  }
  const manual=document.createElement('details');manual.className='neko-pers-manual';
  const ms=document.createElement('summary');ms.textContent='说明书';
  const mb=document.createElement('div');
  for(const c of codes){const s=document.createElement('span');s.className='neko-pers-line';s.textContent=P_NAME[c.type]+'：'+c.manual;mb.appendChild(s);}
  manual.append(ms,mb);expand.appendChild(manual);
  btn.addEventListener('click',e=>{e.stopPropagation();
    const toOrig=wrap.dataset.mode==='trans';wrap.dataset.mode=toOrig?'orig':'trans';
    main.style.display=toOrig?'none':'';orig.style.display=toOrig?'':'none';});
  wrap.addEventListener('click',()=>wrap.classList.toggle('open'));
  wrap.append(btn,main,orig,expand);
  cell.textContent='';cell.appendChild(wrap);
  return true;
}
function pScan(){
  if(document.hidden)return 0;
  let n=0;
  document.querySelectorAll('.tableDom td,.sheet-table td,.table-preview-bar td,table td').forEach(td=>{try{if(pTransform(td))n++;}catch(e){}});
  return n;
}
let pDeb=null;
const pObs=new MutationObserver(()=>{clearTimeout(pDeb);pDeb=setTimeout(pScan,400);});
pObs.observe(document.body,{childList:true,subtree:true});
setInterval(pScan,10000);
setTimeout(pScan,600);
window.__nekoMemPersonality={pParse,pCurrent,pScan};
