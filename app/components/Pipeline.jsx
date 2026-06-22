"use client";

import React from "react";

export default function Pipeline({ nodes, status, accent }) {
  return (
    <div style={{ marginTop: 26 }}>
      <div style={{ fontSize: 11, letterSpacing: 2, color: "#8b94a7", marginBottom: 12, fontFamily: "ui-sans-serif,system-ui" }}>
        PIPELINE
      </div>
      {nodes.map((n, idx) => {
        const s = status[n.key] || "idle";
        const dot = s === "done" ? accent : s === "running" ? "#f0b429" : s === "error" ? "#e5484d" : "#3a3f4d";
        return (
          <div key={n.key} style={{ display: "flex", gap: 12, position: "relative", paddingBottom: idx < nodes.length - 1 ? 18 : 0 }}>
            {idx < nodes.length - 1 && (
              <div style={{ position: "absolute", left: 7, top: 18, bottom: 0, width: 2, background: s === "done" ? accent : "#23283400" || "#232834", opacity: s === "done" ? 1 : 0.5 }} />
            )}
            <div className={s === "running" ? "pulse" : ""}
              style={{ width: 16, height: 16, borderRadius: 999, background: dot, flexShrink: 0, marginTop: 2,
                boxShadow: s === "running" ? "0 0 0 4px rgba(240,180,41,0.18)" : "none" }} />
            <div style={{ minWidth: 0 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "baseline" }}>
                <span style={{ fontWeight: 600, fontSize: 15, color: s === "idle" ? "#7b8499" : "#f4f1ea", fontFamily: "ui-sans-serif,system-ui" }}>{n.name}</span>
                {s === "running" && <span style={{ fontSize: 11, color: "#f0b429" }}>working…</span>}
                {s === "done" && <span style={{ fontSize: 11, color: accent }}>done</span>}
                {s === "error" && <span style={{ fontSize: 11, color: "#e5484d" }}>failed</span>}
              </div>
              <div style={{ fontSize: 12.5, color: "#8b94a7", fontFamily: "ui-sans-serif,system-ui" }}>{n.desc}</div>
              <div style={{ fontSize: 11, color: "#5c6275", fontFamily: "ui-monospace,monospace", marginTop: 1 }}>{n.io}</div>
            </div>
          </div>
        );
      })}
      <div style={{ fontSize: 11.5, color: "#5c6275", marginTop: 14, lineHeight: 1.5, fontFamily: "ui-sans-serif,system-ui" }}>
        Four nodes, one shared state. Swap any node and the rest keep working — e.g. point <span style={{ color: "#9aa3b4" }}>Illustrate</span> at a real image model.
      </div>
    </div>
  );
}
