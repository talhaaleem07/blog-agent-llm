// React hook for managing agent state and pipeline execution

"use client";

import React, { useReducer, useCallback, useRef, useEffect } from "react";
import {
  initialState,
  agentReducer,
  pipelineReducer,
  validatePost,
} from "./state";

const INITIAL_PIPELINE_STATE = {
  plan: "idle",
  write: "idle",
  illustrate: "idle",
  compose: "idle",
};

export function useAgent() {
  const [agentState, dispatchAgent] = useReducer(agentReducer, initialState);

  const [pipelineState, dispatchPipeline] = useReducer(
    pipelineReducer,
    INITIAL_PIPELINE_STATE
  );

  const [isRunning, setIsRunning] = React.useState(false);
  const [error, setError] = React.useState("");
  const [post, setPost] = React.useState(null);

  const stateRef = useRef(agentState);

  // Set createdAt only on client to avoid hydration mismatch
  useEffect(() => {
    if (!agentState.createdAt) {
      dispatchAgent({
        type: "RESET",
      });
    }
  }, []);

  async function callNodeApi(node, payload) {
    const response = await fetch(`/api/agent/nodes/${node}`, {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(data?.error || `API request failed with status ${response.status}`);
    }

    if (!data?.success) {
      throw new Error(data?.error || "Node call failed");
    }

    return data.result;
  }

  // Update ref when agentState changes
  useEffect(() => {
    stateRef.current = agentState;
  }, [agentState]);

  const setTitle = useCallback((title) => {
    dispatchAgent({ type: "SET_TITLE", payload: title });
  }, []);

  const handleNodeStart = useCallback((node) => {
    dispatchPipeline({
      type: "SET_NODE_STATUS",
      payload: { node, status: "running" },
    });
  }, []);

  const handleNodeComplete = useCallback((node) => {
    dispatchPipeline({
      type: "SET_NODE_STATUS",
      payload: { node, status: "done" },
    });
  }, []);

  const handleError = useCallback((errorMessage) => {
    setError(errorMessage);
    dispatchPipeline({ type: "SET_ERROR" });
  }, []);

  const run = useCallback(async () => {
    if (!agentState.title.trim() || isRunning) return;

    setIsRunning(true);
    setError("");
    setPost(null);
    dispatchPipeline({ type: "RESET_PIPELINE" });

    try {
      handleNodeStart("plan");
      const plan = await callNodeApi("plan", { title: agentState.title });
      handleNodeComplete("plan");
      dispatchAgent({
        type: "UPDATE_FROM_PLAN",
        payload: {
          subtitle: plan.subtitle,
          tone: plan.tone,
          tags: plan.tags,
          sections: plan.sections,
        },
      });

      handleNodeStart("write");
      const markdown = await callNodeApi("write", {
        title: agentState.title,
        subtitle: plan.subtitle,
        sections: plan.sections,
      });
      handleNodeComplete("write");
      dispatchAgent({
        type: "UPDATE_FROM_WRITE",
        payload: markdown,
      });

      handleNodeStart("illustrate");
      const illustration = await callNodeApi("illustrate", {
        title: agentState.title,
        tone: plan.tone,
      });
      handleNodeComplete("illustrate");
      dispatchAgent({
        type: "UPDATE_FROM_ILLUSTRATE",
        payload: {
          palette: illustration.palette,
          eyebrow: illustration.eyebrow,
        },
      });

      handleNodeStart("compose");
      const composed = await callNodeApi("compose", {
        markdown,
      });
      handleNodeComplete("compose");

      setPost({
        title: agentState.title,
        subtitle: plan.subtitle,
        tone: plan.tone,
        tags: plan.tags,
        sections: plan.sections,
        markdown: composed?.markdown ?? markdown,
        palette: illustration.palette,
        eyebrow: illustration.eyebrow,
      });
    } catch (error) {
      handleError(error?.message || "Pipeline execution failed");
    } finally {
      setIsRunning(false);
    }
  }, [agentState.title, isRunning, handleNodeStart, handleNodeComplete, handleError]);

  const reillustrate = useCallback(async () => {
    if (!post || isRunning) return;

    setIsRunning(true);
    setError("");

    try {
      handleNodeStart("illustrate");
      const illustration = await callNodeApi("illustrate", {
        title: agentState.title,
        tone: agentState.tone,
      });
      handleNodeComplete("illustrate");

      dispatchAgent({
        type: "UPDATE_FROM_ILLUSTRATE",
        payload: {
          palette: illustration.palette,
          eyebrow: illustration.eyebrow,
        },
      });
      setPost((prev) =>
        prev
          ? {
              ...prev,
              palette: illustration.palette,
              eyebrow: illustration.eyebrow,
            }
          : null
      );
    } catch (error) {
      handleError(error?.message || "Illustration regeneration failed");
    } finally {
      setIsRunning(false);
    }
  }, [post, isRunning, agentState.title, agentState.tone, handleNodeStart, handleNodeComplete, handleError]);

  const reset = useCallback(() => {
    dispatchAgent({ type: "RESET" });
    dispatchPipeline({ type: "RESET_PIPELINE" });
    setPost(null);
    setError("");
  }, []);

  const validation = validatePost(agentState);

  return {
    // State
    agentState,
    pipelineState,
    isRunning,
    error,
    post,
    validation,

    // Actions
    setTitle,
    run,
    reillustrate,
    reset,

    // Internal
    stateRef,
  };
}
