#!/usr/bin/env node
/*
 * 夜场滚球
 * 台布绷在四根桩上：左近(0,0)=0，右近(1,0)=0，左远(0,1)=0，右远(1,1)=8。
 * 布面是过四根桩的双线性曲面 z = 8xy（连着的一块，不是四条直边）。
 * 每颗球沿自己所在点的下坡方向滚一步（步长 0.2）即停，
 * 往低处滚，不拿右远角那根最高的桩当方向。
 *
 * 用法：node lab/roll.mjs
 * 输出：lab/roll-list.txt（单子）  lab/roll.svg（图）
 */
import {writeFileSync} from "node:fs";
import {dirname, join} from "node:path";
import {fileURLToPath} from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const fail = (msg) => { throw new Error(msg); };

/* ---------------- 台布：四根桩 + 布面 ---------------- */
const posts = [
  {corner: "左近", x: 0, y: 0, h: 0},
  {corner: "右近", x: 1, y: 0, h: 0},
  {corner: "左远", x: 0, y: 1, h: 0},
  {corner: "右远", x: 1, y: 1, h: 8},
];
const z = (x, y) => 8 * x * y;        // 过四根桩的布面
const grad = (x, y) => [8 * y, 8 * x]; // 坡度（梯度）

/* ---------------- 两颗球，各滚一步 ---------------- */
const STEP = 0.2;
const balls = [
  {name: "球1", start: [0.5, 0.5],   expect: [0.3586, 0.3586], color: "#ff8fa3"},
  {name: "球2", start: [0.25, 0.75], expect: [0.0603, 0.6868], color: "#7bdff2"},
];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

for (const b of balls) {
  const [sx, sy] = b.start;
  const [gx, gy] = grad(sx, sy);
  const n = Math.hypot(gx, gy);
  if (n === 0) fail(`${b.name} 所在点没有坡度`);
  b.grad = [gx, gy];
  b.dir = [-gx / n, -gy / n]; // 局部下坡方向，不指向任何一根桩
  b.landing = [sx + STEP * b.dir[0], sy + STEP * b.dir[1]];
  b.z0 = z(sx, sy);
  b.z1 = z(b.landing[0], b.landing[1]);
  b.d0 = Math.hypot(1 - sx, 1 - sy);                    // 离右远高桩的距离（滚前）
  b.d1 = Math.hypot(1 - b.landing[0], 1 - b.landing[1]); // 滚后

  // 校验：步长、落点、往低处、不停在桩上、离高桩更远
  if (Math.abs(dist(b.start, b.landing) - STEP) > 1e-12) fail(`${b.name} 步长不是 0.2`);
  if (Math.abs(b.landing[0] - b.expect[0]) >= 1e-3 ||
      Math.abs(b.landing[1] - b.expect[1]) >= 1e-3) fail(`${b.name} 落点对不上`);
  if (b.z1 >= b.z0) fail(`${b.name} 没有往低处滚`);
  for (const p of posts) {
    if (Math.hypot(b.landing[0] - p.x, b.landing[1] - p.y) < 1e-9) fail(`${b.name} 停在桩上`);
  }
  if (b.d1 <= b.d0) fail(`${b.name} 朝高桩滚了`);
}
if (dist(balls[0].landing, balls[1].landing) < 1e-9) fail("两颗球互换了落点");

/* ---------------- 等高线（按高度，保持原样） ---------------- */
const levels = []; // 布面高度 0.5, 1.0, …, 7.5
for (let h = 0.5; h < 8; h += 0.5) levels.push(h);
// 高度 ≥ h 的面积：A(h) = (1 - h/8) - (h/8)·ln(8/h)，用来核对等高线围出的面积
const areaAbove = (h) => h <= 0 ? 1 : h >= 8 ? 0 : (1 - h / 8) - (h / 8) * Math.log(8 / h);
const bands = [];
for (let i = 0; i <= levels.length; i++) {
  const lo = i === 0 ? 0 : levels[i - 1];
  const hi = i === levels.length ? 8 : levels[i];
  bands.push({lo, hi, area: areaAbove(lo) - areaAbove(hi)});
}

/* ---------------- 投影（斜轴测：x 向右，y 向远，z 向上） ---------------- */
const OX = 250, OY = 650, SC = 360, SK = 0.34, TY = 0.52, KZ = 0.08;
const proj = (x, y, zz = 0) => [OX + SC * (x + SK * y), OY - SC * (TY * y + KZ * zz)];
const pt = (x, y, zz = 0) => proj(x, y, zz).map((v) => v.toFixed(1)).join(",");

/* ---------------- 颜色 ---------------- */
const hex2rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const stops = [[0, "#1d2a5e"], [0.3, "#20639b"], [0.55, "#3ca6a6"], [0.8, "#e0a458"], [1, "#ffd166"]]
  .map(([t, c]) => [t, hex2rgb(c)]);
function cmap(t) {
  let i = 0;
  while (i < stops.length - 2 && t > stops[i + 1][0]) i++;
  const [t0, c0] = stops[i], [t1, c1] = stops[i + 1];
  const k = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
  return `rgb(${c0.map((c, j) => Math.round(c + (c1[j] - c) * k)).join(",")})`;
}

/* ---------------- 画图 ---------------- */
const svg = [];
svg.push(`<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="800" viewBox="0 0 1000 800">`);
svg.push(`<style>text{font-family:'PingFang SC','Hiragino Sans GB','Microsoft YaHei','Noto Sans CJK SC',sans-serif;}</style>`);
svg.push(`<defs>
  <linearGradient id="night" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#070b1d"/><stop offset="1" stop-color="#131c3f"/>
  </linearGradient>
  <marker id="ar1" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
    <path d="M0,0 L10,5 L0,10 z" fill="${balls[0].color}"/>
  </marker>
  <marker id="ar2" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
    <path d="M0,0 L10,5 L0,10 z" fill="${balls[1].color}"/>
  </marker>
</defs>`);
svg.push(`<rect width="1000" height="800" fill="url(#night)"/>`);

// 星空（夜场）
let seed = 20261202;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
for (let i = 0; i < 110; i++) {
  const x = (rnd() * 1000).toFixed(1), y = (rnd() * 300).toFixed(1);
  const r = (0.3 + rnd() * 1.3).toFixed(2), o = (0.25 + rnd() * 0.6).toFixed(2);
  svg.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="#dfe7ff" opacity="${o}"/>`);
}
svg.push(`<circle cx="905" cy="88" r="58" fill="#f5f0dc" opacity="0.12"/>`);
svg.push(`<circle cx="905" cy="88" r="34" fill="#f5f0dc" opacity="0.9"/>`);

// 标题
svg.push(`<text x="40" y="52" font-size="24" font-weight="700" fill="#dfe7ff">夜场 · 从右远角往回看</text>`);
svg.push(`<text x="40" y="78" font-size="13" fill="#8fa0d0">台布 z = 8xy，桩高 0 / 0 / 0 / 8，步长 0.2 —— 球往低处滚，不朝最高的桩</text>`);

// 台面（地面）
svg.push(`<path d="M${pt(-0.08, -0.08)} L${pt(1.08, -0.08)} L${pt(1.08, 1.08)} L${pt(-0.08, 1.08)} Z" fill="#0e1530"/>`);
for (let g = 0; g <= 1.0001; g += 0.25) {
  svg.push(`<path d="M${pt(g, 0)} L${pt(g, 1)}" stroke="#26346b" stroke-width="1" fill="none"/>`);
  svg.push(`<path d="M${pt(0, g)} L${pt(1, g)}" stroke="#26346b" stroke-width="1" fill="none"/>`);
}
svg.push(`<path d="M${pt(0, 0)} L${pt(1, 0)} L${pt(1, 1)} L${pt(0, 1)} Z" fill="none" stroke="#3d4f8f" stroke-width="1.5"/>`);

// 布面：连着的一块（网格曲面，按高度上色，远先近后）
const N = 44, quads = [];
for (let i = 0; i < N; i++) {
  for (let j = 0; j < N; j++) {
    const x0 = i / N, x1 = (i + 1) / N, y0 = j / N, y1 = (j + 1) / N;
    const zm = (z(x0, y0) + z(x1, y0) + z(x1, y1) + z(x0, y1)) / 4;
    quads.push({
      d: `M${pt(x0, y0, z(x0, y0))} L${pt(x1, y0, z(x1, y0))} L${pt(x1, y1, z(x1, y1))} L${pt(x0, y1, z(x0, y1))} Z`,
      yx: (y0 + y1) / 2 + (x0 + x1) / 2000,
      c: cmap(zm / 8),
    });
  }
}
quads.sort((a, b) => b.yx - a.yx);
for (const q of quads) svg.push(`<path d="${q.d}" fill="${q.c}" stroke="${q.c}" stroke-width="0.4"/>`);

// 等高线：按高度画在布面上（z = h 即 xy = h/8，保持原样）
for (const h of levels) {
  const pts = [];
  const x0 = h / 8;
  for (let i = 0; i <= 120; i++) {
    const x = x0 + (1 - x0) * (i / 120);
    pts.push(pt(x, h / (8 * x), h));
  }
  svg.push(`<path d="M${pts.join(" L")}" fill="none" stroke="#eaf2ff" stroke-width="1.1" opacity="0.5"/>`);
}

// 四根桩：空心圈 + 高度标注（右远标 8，其余标 0）
for (const p of posts) {
  const [cx, cy] = proj(p.x, p.y, p.h);
  if (p.h > 0) {
    const [bx, by] = proj(p.x, p.y, 0);
    svg.push(`<line x1="${bx.toFixed(1)}" y1="${by.toFixed(1)}" x2="${cx.toFixed(1)}" y2="${cy.toFixed(1)}" stroke="#e8eeff" stroke-width="3"/>`);
  }
  const r = p.h > 0 ? 9 : 7;
  svg.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r}" fill="#0b1026" stroke="#e8eeff" stroke-width="2.5"/>`);
  svg.push(`<text x="${(cx + 13).toFixed(1)}" y="${(cy - 9).toFixed(1)}" font-size="${p.h > 0 ? 20 : 15}" font-weight="700" fill="#e8eeff">${p.h}</text>`);
}

// 高桩旁边的一眼：站在右远角看，两颗球只离得更远
{
  const [ex, ey] = proj(1, 1, 8);
  svg.push(`<g transform="translate(${(ex + 58).toFixed(1)},${(ey - 18).toFixed(1)})">
    <ellipse rx="15" ry="9" fill="none" stroke="#ffd166" stroke-width="2"/>
    <circle r="4" fill="#ffd166"/>
  </g>`);
}

// 两颗球：起点画小十字，滚完一步的落点画实心点
balls.forEach((b, i) => {
  const [sx, sy] = proj(b.start[0], b.start[1], b.z0);
  const [lx, ly] = proj(b.landing[0], b.landing[1], b.z1);
  svg.push(`<line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${lx.toFixed(1)}" y2="${ly.toFixed(1)}" stroke="${b.color}" stroke-width="2" stroke-dasharray="6 5" marker-end="url(#ar${i + 1})"/>`);
  svg.push(`<g stroke="${b.color}" stroke-width="2.5" stroke-linecap="round">
    <line x1="${(sx - 6).toFixed(1)}" y1="${(sy - 6).toFixed(1)}" x2="${(sx + 6).toFixed(1)}" y2="${(sy + 6).toFixed(1)}"/>
    <line x1="${(sx - 6).toFixed(1)}" y1="${(sy + 6).toFixed(1)}" x2="${(sx + 6).toFixed(1)}" y2="${(sy - 6).toFixed(1)}"/>
  </g>`);
  svg.push(`<circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="6" fill="${b.color}" stroke="#0b1026" stroke-width="1.5"/>`);
  svg.push(`<text x="${(sx + 10).toFixed(1)}" y="${(sy - 10).toFixed(1)}" font-size="14" font-weight="700" fill="${b.color}">${i + 1}</text>`);
});

// 图例
svg.push(`<g font-size="13" fill="#aebadd">
  <g stroke="#dfe7ff" stroke-width="2.2" stroke-linecap="round">
    <line x1="34" y1="724" x2="46" y2="736"/><line x1="34" y1="736" x2="46" y2="724"/>
  </g>
  <text x="56" y="733">起点</text>
  <circle cx="120" cy="730" r="5.5" fill="#dfe7ff"/>
  <text x="134" y="733">落点（滚完一步）</text>
  <circle cx="272" cy="730" r="6" fill="#0b1026" stroke="#dfe7ff" stroke-width="2"/>
  <text x="286" y="733">桩（旁边标高度）</text>
  <line x1="424" y1="730" x2="458" y2="730" stroke="#eaf2ff" stroke-width="1.2" opacity="0.6"/>
  <text x="466" y="733">等高线（按高度，保持原样）</text>
</g>`);

// 单子：两颗球分开写
const f4 = (v) => v.toFixed(4);
const f1 = (v) => String(v);
svg.push(`<g>
  <rect x="596" y="690" width="388" height="92" rx="10" fill="#101736" stroke="#2c3a6e"/>
  <text x="616" y="718" font-size="14" fill="#dfe7ff">球1  起点 (0.5, 0.5)  →  落点 (${f4(balls[0].landing[0])}, ${f4(balls[0].landing[1])})</text>
  <text x="616" y="744" font-size="14" fill="#dfe7ff">球2  起点 (0.25, 0.75)  →  落点 (${f4(balls[1].landing[0])}, ${f4(balls[1].landing[1])})</text>
  <text x="616" y="768" font-size="11" fill="#8fa0d0">步长 0.2，沿各自点的下坡方向，滚一步即停</text>
</g>`);

svg.push(`</svg>`);
writeFileSync(join(here, "roll.svg"), svg.join("\n") + "\n");

/* ---------------- 单子 ---------------- */
const list = `滚球单子
========
台布 z = 8xy；桩高：左近(0,0)=0，右近(1,0)=0，左远(0,1)=0，右远(1,1)=8
步长 0.2，沿各自点的下坡方向，滚完一步即停

球1
  起点  (0.5, 0.5)
  落点  (${f4(balls[0].landing[0])}, ${f4(balls[0].landing[1])})

球2
  起点  (0.25, 0.75)
  落点  (${f4(balls[1].landing[0])}, ${f4(balls[1].landing[1])})
`;
writeFileSync(join(here, "roll-list.txt"), list);

/* ---------------- 控制台报告 ---------------- */
console.log(list);
for (const b of balls) {
  console.log(`${b.name} 核对：`);
  console.log(`  坡度 (${b.grad[0]}, ${b.grad[1]})，下坡方向 (${b.dir[0].toFixed(4)}, ${b.dir[1].toFixed(4)})，步长 ${dist(b.start, b.landing).toFixed(4)}`);
  console.log(`  高度 ${b.z0.toFixed(4)} → ${b.z1.toFixed(4)}（往低处）`);
  console.log(`  离右远高桩 ${b.d0.toFixed(4)} → ${b.d1.toFixed(4)}（更远，没朝高桩滚）`);
}
console.log("等高线围出的面积（保持原样）：");
let total = 0;
for (const b of bands) {
  total += b.area;
  console.log(`  高度 ${b.lo.toFixed(1)} – ${b.hi.toFixed(1)}：${b.area.toFixed(4)}`);
}
console.log(`  合计 ${total.toFixed(4)}（整块台布 = 1）`);
console.log("\n已写出 lab/roll.svg 和 lab/roll-list.txt");
