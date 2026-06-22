import { NextResponse } from "next/server";
import {
  generatePlan,
  generateWrite,
  generateIllustration,
} from "@/lib/agent/orchestrator";

function jsonResponse(data, status = 200) {
  return NextResponse.json(data, { status });
}

function getNodeFromUrl(url) {
  try {
    const parsed = new URL(url);
    const parts = parsed.pathname.split("/").filter(Boolean);
    return parts[parts.length - 1] || null;
  } catch {
    return null;
  }
}

export async function POST(request) {
  const node = getNodeFromUrl(request.url);
  const body = await request.json().catch(() => null);

  if (!node) {
    return jsonResponse({ success: false, error: "Missing node parameter" }, 400);
  }

  try {
    switch (node) {
      case "plan": {
        if (!body?.title?.trim()) {
          return jsonResponse({ success: false, error: "Missing title" }, 400);
        }

        const result = await generatePlan(body.title.trim());
        return jsonResponse({ success: true, result });
      }

      case "write": {
        if (!body?.title?.trim() || !body?.subtitle || !Array.isArray(body.sections)) {
          return jsonResponse({ success: false, error: "Missing title, subtitle, or sections" }, 400);
        }

        const result = await generateWrite({
          title: body.title.trim(),
          subtitle: String(body.subtitle),
          sections: body.sections,
        });
        return jsonResponse({ success: true, result });
      }

      case "illustrate": {
        if (!body?.title?.trim()) {
          return jsonResponse({ success: false, error: "Missing title" }, 400);
        }

        const result = await generateIllustration({
          title: body.title.trim(),
          tone: String(body.tone || "thoughtful"),
        });
        return jsonResponse({ success: true, result });
      }

      case "compose": {
        if (!body?.markdown) {
          return jsonResponse({ success: false, error: "Missing markdown content" }, 400);
        }

        return jsonResponse({ success: true, result: { markdown: body.markdown } });
      }

      default:
        return jsonResponse({ success: false, error: `Unknown node: ${node}` }, 404);
    }
  } catch (error) {
    return jsonResponse({ success: false, error: error?.message || "Node handler failed" }, 500);
  }
}
