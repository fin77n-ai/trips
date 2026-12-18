#!/usr/bin/env node
/**
 * build_llms.js — 从 index.html 自动提炼 AI 随行助手专供版 llms.txt
 * 零依赖，每次修改 index.html 后运行即可同步更新 llms.txt，避免手抄漂移。
 *
 * 用法：node tools/build_llms.js
 */

const fs = require('fs');
const path = require('path');

const tripDir = path.resolve(__dirname, '..');
const htmlPath = path.join(tripDir, 'index.html');
const outPath = path.join(tripDir, 'llms.txt');

const html = fs.readFileSync(htmlPath, 'utf8');

function decodeEntities(str) {
  return str
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&rarr;/g, '→')
    .replace(/&mdash;/g, '—')
    .replace(/&middot;/g, '·');
}

function stripTags(str) {
  return decodeEntities(
    str
      .replace(/<svg[\s\S]*?<\/svg>/g, '')
      .replace(/<figure[\s\S]*?<\/figure>/g, '')
      .replace(/<button[\s\S]*?<\/button>/g, '')
      .replace(/<a[^>]*class="[^"]*n-(?:nav|photo)[^"]*"[^>]*>[\s\S]*?<\/a>/g, '')
      .replace(/<br\s*\/?>/gi, ' / ')
      .replace(/<\/(p|li|div|summary)>/gi, '\n')
      .replace(/<\/(span|small|b|strong|a)>/gi, ' ')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function oneLine(str) {
  return stripTags(str).replace(/\s*\n+\s*/g, ' · ').trim();
}

// 1. 提取行前待办
const prepSection = (html.match(/<section id="prep">([\s\S]*?)<\/section>/) || [])[1] || '';
const prepItems = [...prepSection.matchAll(/<li class="chk-item"[^>]*>[\s\S]*?<div>([\s\S]*?)<\/div><\/li>/g)]
  .map(m => oneLine(m[1]))
  .filter(Boolean);

// 2. 提取 D1–D7 日卡
const dayIds = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7'];
const daysMd = dayIds.map((did, i) => {
  const m = html.match(new RegExp(`<article class="day-card" id="${did}"[^>]*>([\\s\\S]*?)<\\/article>`));
  if (!m) throw new Error(`Missing #${did}`);
  const dayHtml = m[1];

  const title = oneLine((dayHtml.match(/<div class="h">([\s\S]*?)<\/div>/) || [])[1] || '');
  const sub = oneLine((dayHtml.match(/<div class="s">([\s\S]*?)<\/div>/) || [])[1] || '');
  const budget = oneLine((dayHtml.match(/<details class="budget"><summary>([\s\S]*?)<\/summary>/) || [])[1] || '');

  const tasksBlock = (dayHtml.match(/<div class="day-tasks">[\s\S]*?<ul>([\s\S]*?)<\/ul>/) || [])[1] || '';
  const tasks = [...tasksBlock.matchAll(/<li>([\s\S]*?)<\/li>/g)].map(x => oneLine(x[1]));

  const routeStart = dayHtml.indexOf('<div class="route">');
  const routeHtml = routeStart >= 0 ? dayHtml.slice(routeStart) : '';

  // 按出现顺序遍历 r-node 与 r-seg
  const items = [];
  const tokenRe = /<div class="r-item (r-node|r-seg)">([\s\S]*?)(?=<div class="r-item r-(?:node|seg)">|<a class="gmap"|$)/g;
  let tm;
  while ((tm = tokenRe.exec(routeHtml)) !== null) {
    const kind = tm[1];
    const body = tm[2];
    if (kind === 'r-seg') {
      const segMain = oneLine((body.match(/<div class="seg-main">([\s\S]*?)<\/div>/) || [])[1] || '');
      const segSub = oneLine((body.match(/<div class="seg-sub">([\s\S]*?)<\/div>/) || [])[1] || '');
      if (segMain) {
        items.push(`  - 交通：${segMain}${segSub ? `\n    - 说明：${segSub}` : ''}`);
      }
    } else {
      const time = oneLine((body.match(/<span class="n-time">([\s\S]*?)<\/span>/) || [])[1] || '');
      const name = oneLine((body.match(/<span class="n-name[^"]*">([\s\S]*?)<\/span>/) || [])[1] || '');
      const jp = oneLine((body.match(/<div class="n-jp">([\s\S]*?)<\/div>/) || [])[1] || '');
      const find = oneLine((body.match(/<div class="n-find">([\s\S]*?)<\/div>/) || [])[1] || '');
      const taxiBtn = body.match(/data-taxi-jp="([^"]+)"[^>]*data-taxi-addr="([^"]+)"/);

      let line = `- **${time ? time + ' ' : ''}${name}**`;
      if (jp) line += `（${jp}）`;
      if (find) line += `\n  - ${find}`;
      if (taxiBtn) line += `\n  - 打车给司机看：${decodeEntities(taxiBtn[1])}｜${decodeEntities(taxiBtn[2])}`;

      // 提取折叠区块（Plan B / 备选餐厅 / 本地人私藏 / 转机步骤）
      const exps = [...body.matchAll(/<details class="exp[^"]*"><summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g)];
      for (const e of exps) {
        const sum = oneLine(e[1]);
        const detail = stripTags(e[2]).split('\n').map(s => s.trim()).filter(Boolean).join('；');
        if (sum && detail) {
          line += `\n  - [${sum}] ${detail}`;
        }
      }
      items.push(line);
    }
  }

  return [
    `## D${i + 1} · ${title}`,
    `- 概览：${sub}`,
    budget ? `- 预算：${budget}` : '',
    tasks.length ? `- 今日必记：\n${tasks.map(t => `  - ${t}`).join('\n')}` : '',
    items.join('\n')
  ]
    .filter(Boolean)
    .join('\n');
});

// 3. 提取 MAP_SPOTS 精确日文店名与坐标
const spotsRaw = (html.match(/var MAP_SPOTS=(\[[\s\S]*?\]);/) || [])[1];
const spots = spotsRaw ? JSON.parse(spotsRaw) : [];
const spotsLines = spots.map(s => {
  const days = s.d && s.d.length ? `D${s.d.join(',D')}` : `备选(${s.a.toUpperCase()})`;
  return `- ${s.n} | 日文检索词：${s.q} | 坐标：${s.y},${s.x} | ${days}`;
});

// 4. 组装 llms.txt
const out = `# 北海道七日冬旅随行手册 · AI 助手专供版 (2026.12.25–12.31)

> 在线交互版（含离线地图、日语语音卡、点菜器）：https://fin77n-ai.github.io/trips/trips/2026-12-hokkaido/

## 给 AI 随行助手（Gemini / ChatGPT / Claude）的行动指令

你现在是这趟「2026.12.25–12.31 北海道情侣七日慢游（两人两件大行李箱）」的 24 小时随行地陪。当用户在旅途中向你求助（迷路、误车、暴雪停运、餐厅排队太久、临时换计划、需要和店员/司机沟通）时，严格遵守以下铁律：

1. **先守硬边界再给建议**：
   - **去程航班锁死 (12/25 五)**：ANA NH972 浦东 T2 (08:35) → 羽田 T3 (12:20) → 羽田 T3 拎箱过海关后右手边 10 米 ANA 转机交运口 30 秒放上传送带（无需重值机）→ 免费巴士至 T2 → ANA NH67 羽田 T2 (14:00) → 新千岁国内线 D 口 (15:35)。
   - **返程航班锁死 (12/31 四 · 大晦日)**：ANA NH78 新千岁国内线 D 口 (19:30) → 羽田 T2 (21:10) → 行李直挂浦东不用取箱，T2 同楼上 3F 过国际边检 → ANA NH967 羽田 T2 (22:40) → 浦东 T2 (01:15+1)。
   - **住宿锁死**：12/25–27 洞爷湖万世阁（2晚）；12/27–31 SAPPORO STREAM HOTEL（薄野站直通，4晚）。
2. **硬排除项**：不滑雪、不泡温泉/私汤/足汤、行程期间无公开烟花大会，不要推荐此类替代项。
3. **年末年始 & 16:03 日落红线**：
   - 12 月下旬北海道约 **16:03 日落**，户外景观需卡在 15:15–16:30 蓝调窗口。
   - **Sapporo Factory（NANGA / Mont-bell）12/31 全馆休馆**，户外扫货锁在 D4 (12/28)。
   - **12/31（大晦日）札幌市区百货 17:00–18:00 提前打烊**，下午直接进新千岁国内线 2F（365 天无休）。
4. **Plan B 原则（1:1 替换，不叠加）**：遇暴雪、缆车停运、JR 延误或排队超 45 分钟，直接从当天备选或同片区室内点 1:1 替换，绝不把行程越塞越满。
5. **退税新制（2026-11-01 起）与液体分流**：店里先付含税全价，离境在**羽田 T2** 税关查验后退 10%。因 CTS 国内线无税关且行李直挂浦东，**>100ml 液体（SHIRO 香水、HABA 油等）务必含税买直接塞 CTS 托运箱，不走退税**；羽绒服等非液体退税品随身带至羽田 T2 查验。
6. **现金与交通防呆**：洞爷站不可刷 Suica，道南巴士（¥400）只收现金/PayPay 不支持 Suica；SHO-RIN 汤咖喱、鳥で烧鸟及部分市场老店只收现金。洞爷湖叫车电话：道南ハイヤー 0142-75-2277。
7. **回答格式**：先给 1 句直接结论，再给具体步骤（带精确日文店名、步行/打车分钟数、是否需预约或现金）；若需现场求助，顺手附 1 句可直接展示给日本店员/司机的**大字日文短句**。

---

## 行前关键待办摘要

${prepItems.map(x => `- ${x}`).join('\n')}

---

${daysMd.join('\n\n---\n\n')}

---

## 核心点位精确日文名与坐标（供导航与就近推荐）

${spotsLines.join('\n')}
`;

fs.writeFileSync(outPath, out, 'utf8');
const bytes = Buffer.byteLength(out, 'utf8');
const lines = out.split('\n').length;
console.log(`✅ Generated ${outPath} (${(bytes / 1024).toFixed(1)} KB, ${lines} lines, ${spots.length} spots)`);
