"use client";

import React from "react";
import { buildHeroSVG, mdToHtml, escapeHtml, cleanHex } from "@/lib/utils/hero";

export default function PostView({ post, running, accent, seed, onCopy, onReillustrate, copied }) {
  if (!post) {
    return (
      <div style={{ background: "#f6f1e7", borderRadius: 14, padding: 28, minHeight: 420, overflow: "hidden", boxShadow: "0 20px 60px rgba(0,0,0,0.4)" }}>
        <div style={{ height: 420, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", color: "#9c9488" }}>
          <div style={{ fontSize: 40, marginBottom: 8 }}>📝</div>
          <div style={{ fontFamily: "Georgia,serif", fontSize: 20, color: "#1c1814" }}>Your post will appear here</div>
          <div style={{ color: "#9c9488", fontSize: 14, marginTop: 6, fontFamily: "ui-sans-serif,system-ui" }}>
            {running ? "The agent is working through the pipeline…" : "Give the agent a title and run it."}
          </div>
        </div>
      </div>
    );
  }

  const heroSVG = buildHeroSVG(post.title, post.eyebrow, post.palette, seed);
  const words = (post.markdown.match(/\S+/g) || []).length;
  const readMins = Math.max(1, Math.round(words / 200));

  function downloadHtml() {
    const POST_CSS = `
.post-body{color:#2b2622;font-family:Georgia,'Times New Roman',serif;font-size:18px;line-height:1.75}
.post-body h1,.post-body h2,.post-body h3{font-family:Georgia,serif;color:#1c1814;line-height:1.25;margin:1.8em 0 .5em}
.post-body h2{font-size:1.5em;padding-left:.6em;border-left:4px solid var(--accent,#c9a14a)}
.post-body h3{font-size:1.2em}
.post-body p{margin:0 0 1.1em}
.post-body ul,.post-body ol{margin:0 0 1.1em 1.3em}
.post-body li{margin:.35em 0}
.post-body blockquote{margin:1.2em 0;padding:.2em 0 .2em 1.1em;border-left:3px solid var(--accent,#c9a14a);color:#5b534a;font-style:italic}
.post-body code{background:#efe9df;padding:.1em .4em;border-radius:4px;font-size:.9em;font-family:ui-monospace,monospace}
.post-body a{color:#7a5a12;text-decoration:underline}
    `;
    const doc = `<!doctype html><meta charset="utf-8"><title>${escapeHtml(post.title)}</title>
<style>body{max-width:720px;margin:0 auto;padding:40px 20px;background:#f6f1e7}${POST_CSS}</style>
<div style="--accent:${accent}">${heroSVG}
<h1 style="font-family:Georgia,serif;font-size:2.2em;margin:.6em 0 .1em;color:#1c1814">${escapeHtml(post.title)}</h1>
<p style="font-family:ui-sans-serif,system-ui;color:#7a6f60;margin:0 0 1.4em">${escapeHtml(post.subtitle)}</p>
<div class="post-body">${mdToHtml(post.markdown)}</div></div>`;
    const blob = new Blob([doc], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = (post.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40) || "post") + ".html";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div style={{ background: "#f6f1e7", borderRadius: 14, padding: 0, minHeight: 420, overflow: "hidden", boxShadow: "0 20px 60px rgba(0,0,0,0.4)" }}>
      <div style={{ "--accent": accent }}>
        <div dangerouslySetInnerHTML={{ __html: heroSVG }} />
        <div style={{ padding: "26px 34px 40px" }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 14 }}>
            {(post.tags || []).map((t) => (
              <span key={t} style={{ fontSize: 11, padding: "3px 9px", borderRadius: 999, background: "#ece4d6", color: "#7a6f60", fontFamily: "ui-sans-serif,system-ui", letterSpacing: 0.4 }}>{t}</span>
            ))}
            <span style={{ fontSize: 12, color: "#9c9488", marginLeft: "auto", fontFamily: "ui-sans-serif,system-ui" }}>{readMins} min read · {words} words</span>
          </div>
          <h1 style={{ fontFamily: "Georgia,serif", fontSize: 34, lineHeight: 1.2, color: "#1c1814", margin: "0 0 8px" }}>{post.title}</h1>
          {post.subtitle && <p style={{ fontFamily: "ui-sans-serif,system-ui", color: "#7a6f60", fontSize: 16, margin: "0 0 22px" }}>{post.subtitle}</p>}
          <div className="post-body" dangerouslySetInnerHTML={{ __html: mdToHtml(post.markdown) }} />

          <div style={{ display: "flex", gap: 8, marginTop: 30, paddingTop: 20, borderTop: "1px solid #e3dccd", flexWrap: "wrap" }}>
            <button onClick={onCopy} style={btn(accent)}>{copied ? "Copied" : "Copy markdown"}</button>
            <button onClick={downloadHtml} style={btnGhost()}>Download HTML</button>
            <button onClick={onReillustrate} disabled={running} style={btnGhost()}>New artwork</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function btn(accent) {
  return { padding: "9px 16px", borderRadius: 8, border: "none", background: accent, color: "#15110a", fontWeight: 700, fontSize: 13.5, cursor: "pointer", fontFamily: "ui-sans-serif,system-ui" };
}
function btnGhost() {
  return { padding: "9px 16px", borderRadius: 8, border: "1px solid #d8cfbe", background: "transparent", color: "#5b534a", fontWeight: 600, fontSize: 13.5, cursor: "pointer", fontFamily: "ui-sans-serif,system-ui" };
}
