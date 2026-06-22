"use client";

import React, { useMemo } from "react";
import Pipeline from "./Pipeline";
import PostView from "./PostView";
import { useAgent } from "@/lib/agent/useAgent";

const NODES = [
  { key: "plan", name: "Plan", desc: "Outline, angle, tags", io: "title → outline" },
  { key: "write", name: "Write", desc: "Draft the full post", io: "outline → markdown" },
  { key: "illustrate", name: "Illustrate", desc: "Art direction → hero image", io: "tone → artwork" },
  { key: "compose", name: "Compose", desc: "Assemble the finished post", io: "everything → post" },
];

const SAMPLES = [
  "Why your side project never ships",
  "What I learned migrating a monolith to event-driven services",
  "The quiet cost of premature abstraction",
  "How agents actually decide what to do next",
];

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
@media (prefers-reduced-motion: reduce){.pulse{animation:none!important}}
@keyframes pulsy{0%,100%{opacity:1}50%{opacity:.35}}
.pulse{animation:pulsy 1s ease-in-out infinite}
`;

export default function BlogAgent() {
  const {
    agentState,
    pipelineState,
    isRunning,
    error,
    post,
    setTitle,
    run,
    reillustrate,
  } = useAgent();

  const [copied, setCopied] = React.useState(false);

  const accent = useMemo(
    () => (post ? cleanHex(post.palette?.[2], "#c9a14a") : "#c9a14a"),
    [post]
  );

  const title = agentState.title;

  function copyMd() {
    if (!post) return;
    navigator.clipboard?.writeText(post.markdown).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  return (
    <div
      style={{ background: "#0e1016", minHeight: "100vh", color: "#e7e3da" }}
      suppressHydrationWarning
    >
      <style>{POST_CSS}</style>
      <div style={{ maxWidth: 1180, margin: "0 auto", padding: "28px 20px 60px" }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 12, marginBottom: 4 }}>
          <span style={{ fontSize: 11, letterSpacing: 3, color: accent, fontWeight: 700, fontFamily: "ui-sans-serif,system-ui" }}>
            AUTONOMOUS AGENT
          </span>
        </div>
        <h1 style={{ fontFamily: "Georgia,serif", fontSize: 30, margin: "0 0 24px", color: "#f4f1ea" }}>
          The blog machine
        </h1>

        <div style={{ display: "grid", gridTemplateColumns: "minmax(280px,400px) 1fr", gap: 28, alignItems: "start" }} className="layout">
          <div>
            <label style={{ fontSize: 11, letterSpacing: 2, color: "#8b94a7", fontFamily: "ui-sans-serif,system-ui" }}>
              GIVE IT A TITLE
            </label>
            <textarea
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) run();
              }}
              placeholder="e.g. Why your side project never ships"
              maxLength={200}
              rows={2}
              style={{
                width: "100%",
                marginTop: 8,
                padding: "12px 14px",
                borderRadius: 10,
                background: "#171a23",
                border: "1px solid #2a2f3d",
                color: "#f4f1ea",
                fontSize: 16,
                resize: "vertical",
                fontFamily: "ui-sans-serif,system-ui",
                boxSizing: "border-box",
              }}
            />

            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
              {SAMPLES.map((sample) => (
                <button
                  key={sample}
                  onClick={() => setTitle(sample)}
                  style={{
                    fontSize: 12,
                    padding: "5px 9px",
                    borderRadius: 999,
                    cursor: "pointer",
                    background: "#171a23",
                    border: "1px solid #2a2f3d",
                    color: "#9aa3b4",
                    fontFamily: "ui-sans-serif,system-ui",
                  }}
                >
                  {sample.length > 28 ? `${sample.slice(0, 28)}…` : sample}
                </button>
              ))}
            </div>

            <button
              onClick={run}
              disabled={isRunning || !title.trim()}
              style={{
                width: "100%",
                marginTop: 14,
                padding: "13px",
                borderRadius: 10,
                border: "none",
                cursor: isRunning || !title.trim() ? "default" : "pointer",
                background: isRunning || !title.trim() ? "#2a2f3d" : accent,
                color: isRunning || !title.trim() ? "#6b7280" : "#15110a",
                fontWeight: 700,
                fontSize: 15,
                fontFamily: "ui-sans-serif,system-ui",
              }}
            >
              {isRunning ? "Agent running…" : "Run agent  ⌘↵"}
            </button>

            <Pipeline nodes={NODES} status={pipelineState} accent={accent} />

            {error && (
              <div style={{ marginTop: 16, padding: 12, borderRadius: 8, background: "#2a1416", border: "1px solid #5a2327", color: "#f5a3a6", fontSize: 13, fontFamily: "ui-sans-serif,system-ui" }}>
                {error} — try running it again.
              </div>
            )}
          </div>

          <PostView
            post={post}
            running={isRunning}
            accent={accent}
            seed={post ? post.markdown.length : 0}
            onCopy={copyMd}
            onReillustrate={reillustrate}
            copied={copied}
          />
        </div>
      </div>
      <style>{`@media (max-width:760px){.layout{grid-template-columns:1fr!important}}`}</style>
    </div>
  );
}

function cleanHex(h, fallback) {
  if (typeof h !== "string") return fallback;
  let v = h.trim();
  if (!v.startsWith("#")) v = `#${v}`;
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(v) ? v : fallback;
}
