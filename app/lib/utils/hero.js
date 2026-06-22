// ── tiny, safe markdown renderer ───────────────────────────────────────────
export function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function inline(s) {
  let t = escapeHtml(s);
  t = t.replace(/`([^`]+)`/g, "<code>$1</code>");
  t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  t = t.replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");
  t = t.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>');
  return t;
}

export function mdToHtml(md) {
  const lines = String(md).replace(/\r/g, "").split("\n");
  let html = "";
  let i = 0;
  const flushList = (tag, items) => `<${tag}>${items.map((x) => `<li>${inline(x)}</li>`).join("")}</${tag}>`;
  while (i < lines.length) {
    const line = lines[i];
    if (/^\s*$/.test(line)) { i++; continue; }
    let m;
    if ((m = line.match(/^(#{1,4})\s+(.*)$/))) {
      const lvl = m[1].length;
      html += `<h${lvl}>${inline(m[2])}</h${lvl}>`;
      i++; continue;
    }
    if (/^>\s?/.test(line)) {
      const buf = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) { buf.push(lines[i].replace(/^>\s?/, "")); i++; }
      html += `<blockquote>${inline(buf.join(" "))}</blockquote>`;
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*[-*]\s+/, "")); i++; }
      html += flushList("ul", items);
      continue;
    }
    if (/^\s*\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*\d+\.\s+/, "")); i++; }
      html += flushList("ol", items);
      continue;
    }
    const buf = [];
    while (i < lines.length && !/^\s*$/.test(lines[i]) && !/^(#{1,4}\s|>\s?|\s*[-*]\s|\s*\d+\.\s)/.test(lines[i])) {
      buf.push(lines[i]); i++;
    }
    html += `<p>${inline(buf.join(" "))}</p>`;
  }
  return html;
}

// ── deterministic art from a palette + seed ────────────────────────────────
function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function cleanHex(h, fallback) {
  if (typeof h !== "string") return fallback;
  let v = h.trim();
  if (!v.startsWith("#")) v = "#" + v;
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(v) ? v : fallback;
}

export function buildHeroSVG(title, eyebrow, palette, seed) {
  const p = [
    cleanHex(palette?.[0], "#1f2a44"),
    cleanHex(palette?.[1], "#3b4d7a"),
    cleanHex(palette?.[2], "#c9a14a"),
  ];
  const rng = mulberry32(hashSeed(title + ":" + seed));
  const blobs = [];
  for (let n = 0; n < 6; n++) {
    const cx = Math.round(rng() * 1200);
    const cy = Math.round(rng() * 630);
    const r = Math.round(120 + rng() * 260);
    const fill = p[Math.floor(rng() * p.length)];
    blobs.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" opacity="0.55"/>`);
  }
  // wrap title into lines (~24 chars)
  const words = String(title).split(/\s+/);
  const lines = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > 24) { lines.push(cur.trim()); cur = w; }
    else cur = (cur + " " + w).trim();
  }
  if (cur) lines.push(cur);
  const startY = 540 - (lines.length - 1) * 64;
  const tspans = lines
    .map((l, idx) => `<tspan x="64" y="${startY + idx * 64}">${escapeHtml(l)}</tspan>`)
    .join("");
  return `<svg viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg" width="100%" style="display:block">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${p[0]}"/>
      <stop offset="1" stop-color="${p[1]}"/>
    </linearGradient>
    <linearGradient id="scrim" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0.4" stop-color="#000" stop-opacity="0"/>
      <stop offset="1" stop-color="#000" stop-opacity="0.62"/>
    </linearGradient>
    <filter id="soft"><feGaussianBlur stdDeviation="55"/></filter>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <g filter="url(#soft)">${blobs.join("")}</g>
  <rect width="1200" height="630" fill="url(#scrim)"/>
  <text x="64" y="92" fill="#fff" opacity="0.82" font-family="ui-sans-serif,system-ui,sans-serif" font-size="22" font-weight="700" letter-spacing="4">${escapeHtml(String(eyebrow || "ESSAY").toUpperCase())}</text>
  <text fill="#fff" font-family="Georgia,'Times New Roman',serif" font-size="58" font-weight="700">${tspans}</text>
</svg>`;
}
