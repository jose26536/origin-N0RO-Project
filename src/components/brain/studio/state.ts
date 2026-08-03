"use client";

import type {
  ProjectStudioState,
  SectionStudioState,
  StudioComment,
  StudioHistoryEvent,
  StudioWorkspaceId,
  WorkspaceStatus,
} from "./types";

const DEFAULT_SECTION: SectionStudioState = {
  status: "in_review",
  version: 1,
};

function key(projectId: string) {
  return `n0ro_blueprint_studio_${projectId}`;
}

function emptyState(): ProjectStudioState {
  return { sections: {}, comments: [], history: [] };
}

export function loadStudioState(projectId: string): ProjectStudioState {
  if (typeof window === "undefined") return emptyState();
  try {
    const raw = window.localStorage.getItem(key(projectId));
    if (!raw) return emptyState();
    return JSON.parse(raw) as ProjectStudioState;
  } catch {
    return emptyState();
  }
}

export function saveStudioState(projectId: string, state: ProjectStudioState) {
  window.localStorage.setItem(key(projectId), JSON.stringify(state));
}

export function getSectionState(
  state: ProjectStudioState,
  section: StudioWorkspaceId,
): SectionStudioState {
  return state.sections[section] ?? DEFAULT_SECTION;
}

export function setSectionStatus(
  state: ProjectStudioState,
  section: StudioWorkspaceId,
  status: WorkspaceStatus,
): ProjectStudioState {
  const current = getSectionState(state, section);
  const event: StudioHistoryEvent = {
    id: crypto.randomUUID(),
    section,
    action: status === "approved" ? "approved" : "reopened",
    note:
      status === "approved"
        ? "Section approved"
        : `Status moved to ${status.replace("_", " ")}`,
    createdAt: new Date().toISOString(),
  };
  return {
    ...state,
    sections: {
      ...state.sections,
      [section]: {
        ...current,
        status,
        version: status === "approved" ? current.version : current.version,
      },
    },
    history: [event, ...state.history].slice(0, 100),
  };
}

export function bumpSectionVersion(
  state: ProjectStudioState,
  section: StudioWorkspaceId,
  note: string,
): ProjectStudioState {
  const current = getSectionState(state, section);
  const event: StudioHistoryEvent = {
    id: crypto.randomUUID(),
    section,
    action: "regenerated",
    note,
    createdAt: new Date().toISOString(),
  };
  return {
    ...state,
    sections: {
      ...state.sections,
      [section]: {
        status: "in_review",
        version: current.version + 1,
      },
    },
    history: [event, ...state.history].slice(0, 100),
  };
}

export function addComment(
  state: ProjectStudioState,
  section: StudioWorkspaceId,
  body: string,
): ProjectStudioState {
  const comment: StudioComment = {
    id: crypto.randomUUID(),
    section,
    body,
    author: "Internal",
    createdAt: new Date().toISOString(),
  };
  const event: StudioHistoryEvent = {
    id: crypto.randomUUID(),
    section,
    action: "commented",
    note: body.slice(0, 80),
    createdAt: comment.createdAt,
  };
  return {
    ...state,
    comments: [comment, ...state.comments],
    history: [event, ...state.history].slice(0, 100),
  };
}
