// Agent state management

export const initialState = {
  // Input
  title: "",

  // Plan output
  subtitle: "",
  tone: "",
  tags: [],
  sections: [],

  // Write output
  markdown: "",

  // Illustrate output
  palette: ["#1f2a44", "#3b4d7a", "#c9a14a"],
  eyebrow: "Essay",

  // Pipeline metadata
  createdAt: null,
  updatedAt: null,
};

export const nodeStates = {
  idle: "idle",
  running: "running",
  done: "done",
  error: "error",
};

/**
 * State reducer for managing pipeline node states
 */
export function pipelineReducer(state, action) {
  switch (action.type) {
    case "SET_NODE_STATUS":
      return {
        ...state,
        [action.payload.node]: action.payload.status,
      };

    case "RESET_PIPELINE":
      return {
        idle: "idle",
        plan: "idle",
        write: "idle",
        illustrate: "idle",
        compose: "idle",
      };

    case "SET_ERROR":
      return {
        ...state,
        plan: state.plan === "running" ? "error" : state.plan,
        write: state.write === "running" ? "error" : state.write,
        illustrate: state.illustrate === "running" ? "error" : state.illustrate,
        compose: state.compose === "running" ? "error" : state.compose,
      };

    default:
      return state;
  }
}

/**
 * Agent state reducer for content state
 */
export function agentReducer(state, action) {
  switch (action.type) {
    case "SET_TITLE":
      return {
        ...state,
        title: action.payload,
      };

    case "UPDATE_FROM_PLAN":
      return {
        ...state,
        subtitle: action.payload.subtitle,
        tone: action.payload.tone,
        tags: action.payload.tags,
        sections: action.payload.sections,
        updatedAt: new Date().toISOString(),
      };

    case "UPDATE_FROM_WRITE":
      return {
        ...state,
        markdown: action.payload,
        updatedAt: new Date().toISOString(),
      };

    case "UPDATE_FROM_ILLUSTRATE":
      return {
        ...state,
        palette: action.payload.palette,
        eyebrow: action.payload.eyebrow,
        updatedAt: new Date().toISOString(),
      };

    case "RESET":
      return {
        ...initialState,
        createdAt: new Date().toISOString(),
      };

    default:
      return state;
  }
}

/**
 * Validates agent state for completeness
 */
export function validatePost(state) {
  const errors = [];

  if (!state.title?.trim()) errors.push("Title is required");
  if (!state.subtitle?.trim()) errors.push("Subtitle is required");
  if (!state.markdown?.trim()) errors.push("Markdown content is required");
  if (!Array.isArray(state.palette) || state.palette.length < 3)
    errors.push("Valid color palette is required");
  if (!state.eyebrow?.trim()) errors.push("Eyebrow label is required");

  return {
    isValid: errors.length === 0,
    errors,
  };
}
