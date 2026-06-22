// ─────────────────────────────────────────────────────────────────────────
// orchestrator.js — real LangGraph StateGraph implementation
//
// Maps to requirements doc sections:
//   6.1  Shared state contract  -> BlogState (Annotation.Root) below
//   6.2  Node contract          -> every node fn is (state) => partialUpdate
//   6.3  bullet 1 (swap art)    -> illustrateNode is isolated, swap freely
//   6.3  bullet 2 (fan-out)     -> routeAfterPlan + writeSectionNode + mergeSectionsNode
//   6.3  bullet 3 (conditional) -> addConditionalEdges after write/mergeSections
//   IR2  JSON fallback parsing  -> withStructuredOutputSafe()
//   IR4  token budgets          -> unchanged from prior version (1024/2048/256)
//
// Compatibility note: app/api/agent/nodes/[node]/route.js calls one node at
// a time over separate HTTP requests (the browser owns sequencing). A
// StateGraph is built to run as a single .invoke()/.stream() call instead.
// Rather than break that contract, this file keeps the graph as the source
// of truth for the *pipeline shape* (state, edges, conditional routing,
// fan-out), and exports thin per-node wrapper functions with the same
// names/signatures the route already imports, so route.js and useAgent.js
// do not need to change. The full graph is also exported (blogGraph) for
// anyone who wants to .invoke() the whole pipeline in one call.
// ─────────────────────────────────────────────────────────────────────────

import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { StateGraph, Annotation, START, END, Send } from "@langchain/langgraph";

const GEMINI_MODEL = "gemini-2.5-flash";
const REWRITE_WORD_THRESHOLD = 500;

function getApiKey() {
  const apiKey = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Gemini API key is not set. Set GOOGLE_API_KEY or GEMINI_API_KEY.");
  }
  return apiKey;
}

function getGeminiClient() {
  return new ChatGoogleGenerativeAI({
    model: GEMINI_MODEL,
    apiKey: getApiKey(),
  });
}

function countWords(markdown) {
  return (String(markdown).match(/\S+/g) || []).length;
}

// IR2: tolerate extra prose / code fences around structured JSON.
// withStructuredOutput() already asks the model for JSON-only, but if it
// ever wraps the answer in commentary or fences, fall back to manual
// extraction instead of throwing immediately.
async function withStructuredOutputSafe(llm, schema, messages, callOptions) {
  const runnable = llm.withStructuredOutput(schema);
  try {
    return await runnable.invoke(messages, callOptions);
  } catch (structuredError) {
    try {
      const raw = await llm.invoke(messages, callOptions);
      const text = typeof raw?.content === "string" ? raw.content : String(raw?.content ?? "");
      const cleaned = text.replace(/```json/gi, "").replace(/```/g, "").trim();
      const start = cleaned.indexOf("{");
      const end = cleaned.lastIndexOf("}");
      if (start === -1 || end === -1 || end < start) {
        throw structuredError;
      }
      return JSON.parse(cleaned.slice(start, end + 1));
    } catch {
      throw structuredError;
    }
  }
}

// Schemas (unchanged from prior version).
const planSchema = {
  title: "PlanResult",
  type: "object",
  properties: {
    subtitle: { type: "string" },
    tone: { type: "string" },
    tags: { type: "array", items: { type: "string" } },
    sections: { type: "array", items: { type: "string" } },
  },
  required: ["subtitle", "tone", "tags", "sections"],
};

const illustrationSchema = {
  title: "IllustrationResult",
  type: "object",
  properties: {
    palette: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 3 },
    eyebrow: { type: "string" },
  },
  required: ["palette", "eyebrow"],
};

// 6.1 Shared state contract.
// Every field from the spec's state contract, plus two additions needed for
// 6.3's conditional edge: wordCount (the check itself) and rewritten (a
// guard so the rewrite branch can never fire twice on the same run).
const BlogState = Annotation.Root({
  title: Annotation(),
  mode: Annotation(),
  subtitle: Annotation(),
  tone: Annotation(),
  tags: Annotation(),
  sections: Annotation(),
  markdown: Annotation(),
  wordCount: Annotation(),
  rewritten: Annotation({ reducer: (_left, right) => right, default: () => false }),
  palette: Annotation(),
  eyebrow: Annotation(),
  // Fan-out accumulator: each writeSection task appends one entry here.
  // Needs a concatenating reducer, since N parallel Send() calls each
  // contribute one element rather than overwriting the whole array.
  sectionDrafts: Annotation({
    reducer: (left = [], right) => left.concat(right),
    default: () => [],
  }),
});

// 6.2 Nodes: every fn takes the FULL state, returns only its own fields.

async function planNode(state) {
  const llm = getGeminiClient();
  const result = await withStructuredOutputSafe(
    llm,
    planSchema,
    [
      new SystemMessage({
        content: "You are a sharp blog editor. Reply with ONLY valid JSON, no prose, no code fences.",
      }),
      new HumanMessage({
        content: `Plan a blog post.
Title: "${state.title}"
Return: {"subtitle":"one-line deck","tone":"adjective","tags":["t1","t2","t3"],"sections":["Heading 1","Heading 2","Heading 3","Heading 4"]}`,
      }),
    ],
    { maxOutputTokens: 1024, temperature: 0.7 }
  );

  return {
    subtitle: result.subtitle || "",
    tone: result.tone || "",
    tags: Array.isArray(result.tags) ? result.tags : [],
    sections: Array.isArray(result.sections) ? result.sections : [],
  };
}

// Single-call write (default mode) -- one Gemini call for the whole post.
async function writeNode(state) {
  const llm = getGeminiClient();
  const response = await llm.invoke(
    [
      new SystemMessage({
        content:
          "You are an expert blog writer. Write in plain, human, conversational English. Short sentences are fine. No cliches like 'dive into', 'leverage', 'in today's world', 'game-changing'. Output GitHub-flavored markdown only -- no title H1, no frontmatter, no commentary.",
      }),
      new HumanMessage({
        content: `Write a ~600 word blog post.
Title: "${state.title}"
Angle: ${state.subtitle}
Use these as ## section headings: ${(state.sections || []).join(" | ")}
Open with a short hook paragraph before the first heading. End with a brief takeaway.`,
      }),
    ],
    { maxOutputTokens: 2048, temperature: 0.8 }
  );

  const markdown = typeof response?.content === "string" ? response.content : String(response?.content ?? "");
  return { markdown, wordCount: countWords(markdown) };
}

// Fan-out unit (6.3 bullet 2) -- one Gemini call per section heading.
// Returns one entry for the sectionDrafts accumulator, tagged with its
// position so mergeSectionsNode can put things back in spec order even
// though parallel calls can resolve out of order.
async function writeSectionNode({ title, subtitle, heading, index }) {
  const llm = getGeminiClient();
  const response = await llm.invoke(
    [
      new SystemMessage({
        content:
          "You are an expert blog writer. Write in plain, human, conversational English. No cliches. Output GitHub-flavored markdown only for this one section -- no title H1, no frontmatter, no commentary.",
      }),
      new HumanMessage({
        content: `Write the "${heading}" section (~120-150 words) of a blog post.
Title: "${title}"
Angle: ${subtitle}
Start with "## ${heading}" then the section body.`,
      }),
    ],
    { maxOutputTokens: 512, temperature: 0.8 }
  );

  const body = typeof response?.content === "string" ? response.content : String(response?.content ?? "");
  return { sectionDrafts: [{ index, body }] };
}

// Fan-in (6.3 bullet 2) -- reassembles sectionDrafts in original order.
async function mergeSectionsNode(state) {
  const ordered = [...state.sectionDrafts].sort((a, b) => a.index - b.index);
  const markdown = ordered.map((d) => d.body.trim()).join("\n\n");
  return { markdown, wordCount: countWords(markdown) };
}

// Rewrite branch (6.3 bullet 3) -- only reached via the conditional edge.
async function rewriteNode(state) {
  const llm = getGeminiClient();
  const response = await llm.invoke(
    [
      new SystemMessage({
        content:
          "You are an expert blog editor. Expand the given draft to at least 550 words while keeping the same structure, headings, and voice. Output GitHub-flavored markdown only -- no commentary about the changes.",
      }),
      new HumanMessage({
        content: `Title: "${state.title}"
Angle: ${state.subtitle}
Current draft:
${state.markdown}

Expand this to at least 550 words, keeping the same ## headings and order.`,
      }),
    ],
    { maxOutputTokens: 2048, temperature: 0.8 }
  );

  const markdown = typeof response?.content === "string" ? response.content : String(response?.content ?? "");
  return { markdown, wordCount: countWords(markdown), rewritten: true };
}

async function illustrateNode(state) {
  // 6.3 bullet 1: swap this function body for a real image-model call and
  // nothing else in the graph needs to change -- it only reads title/tone
  // and only writes palette/eyebrow.
  const llm = getGeminiClient();
  const result = await withStructuredOutputSafe(
    llm,
    illustrationSchema,
    [
      new SystemMessage({
        content: "You are an art director. Reply with ONLY valid JSON, no prose, no code fences.",
      }),
      new HumanMessage({
        content: `Pick a harmonious 3-color palette and a one or two word eyebrow label for a blog post.
Title: "${state.title}"
Tone: ${state.tone || "thoughtful"}
Return: {"palette":["#hex","#hex","#hex"],"eyebrow":"WORD"}`,
      }),
    ],
    { maxOutputTokens: 256, temperature: 0.7 }
  );

  return {
    palette: Array.isArray(result.palette) ? result.palette.slice(0, 3) : [],
    eyebrow: result.eyebrow || "Essay",
  };
}

// FR8 / 6.3: no model call. A real graph node so it's traced like the rest.
async function composeNode(state) {
  return { markdown: state.markdown };
}

// Routing.

// Router placed right after plan: decides single-call write vs fan-out.
function routeAfterPlan(state) {
  if (state.mode === "fanout" && Array.isArray(state.sections) && state.sections.length > 0) {
    return state.sections.map(
      (heading, index) =>
        new Send("writeSection", { title: state.title, subtitle: state.subtitle, heading, index })
    );
  }
  return "write";
}

// 6.3 bullet 3: conditional edge after the draft exists (from either path).
function routeAfterDraft(state) {
  if (state.wordCount < REWRITE_WORD_THRESHOLD && !state.rewritten) {
    return "rewrite";
  }
  // illustrate only depends on `tone` from plan, not on the draft text --
  // it does not need to wait behind the rewrite branch.
  return "illustrate";
}

// Build the graph.

const graphBuilder = new StateGraph(BlogState)
  .addNode("plan", planNode)
  .addNode("write", writeNode)
  .addNode("writeSection", writeSectionNode)
  .addNode("mergeSections", mergeSectionsNode)
  .addNode("rewrite", rewriteNode)
  .addNode("illustrate", illustrateNode)
  .addNode("compose", composeNode)
  .addEdge(START, "plan")
  .addConditionalEdges("plan", routeAfterPlan, ["write", "writeSection"])
  .addEdge("writeSection", "mergeSections")
  .addConditionalEdges("write", routeAfterDraft, ["rewrite", "illustrate"])
  .addConditionalEdges("mergeSections", routeAfterDraft, ["rewrite", "illustrate"])
  .addEdge("rewrite", "illustrate")
  .addEdge("illustrate", "compose")
  .addEdge("compose", END);

export const blogGraph = graphBuilder.compile();

// Full-pipeline run, with per-node callbacks for the Pipeline.jsx UI.
// Uses streamMode "updates" so each yielded chunk is { nodeName: partialState },
// giving real start/complete events instead of the manual callback calls the
// old entrypoint() version made by hand.
export async function runBlogPipeline(title, onNodeStart, onNodeComplete, onError, options = {}) {
  try {
    const input = { title: String(title).trim(), mode: options.mode || "single" };
    const stream = await blogGraph.stream(input, { streamMode: "updates" });

    for await (const chunk of stream) {
      for (const nodeName of Object.keys(chunk)) {
        onNodeStart?.(nodeName);
        onNodeComplete?.(nodeName);
      }
    }

    const finalState = await blogGraph.invoke(input);
    return { success: true, post: finalState };
  } catch (error) {
    const message = error?.message || "Pipeline execution failed";
    onError?.(message);
    return { success: false, error: message };
  }
}

// Per-node compatibility wrappers.
// Same names/signatures app/api/agent/nodes/[node]/route.js already imports.
// Each just runs the corresponding graph node function directly against a
// minimal state slice, so route.js needs no changes.

export async function generatePlan(title) {
  return planNode({ title });
}

export async function generateWrite({ title, subtitle, sections }) {
  const result = await writeNode({ title, subtitle, sections });
  return result.markdown;
}

export async function generateIllustration({ title, tone }) {
  return illustrateNode({ title, tone });
}

export async function regenerateIllustration(title, tone, onNodeStart, onNodeComplete, onError) {
  try {
    onNodeStart?.("illustrate");
    const illustration = await illustrateNode({ title: String(title).trim(), tone: tone || "thoughtful" });
    onNodeComplete?.("illustrate");
    return { success: true, palette: illustration.palette, eyebrow: illustration.eyebrow };
  } catch (error) {
    const message = error?.message || "Illustration regeneration failed";
    onError?.(message);
    return { success: false, error: message };
  }
}
