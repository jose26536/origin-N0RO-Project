"use client";

import type {
  IntelComment,
  IntelHistoryEvent,
  IntelWorkspaceId,
  ProjectIntelState,
  SectionIntelState,
  WorkspaceStatus,
} from "./types";

const DEFAULT_SECTION: SectionIntelState = {
  status: "in_review",
  version: 1,
};

function key(projectId: string) {
  return `n0ro_blueprint_intelligence_${projectId}`;
}

function emptyState(): ProjectIntelState {
  return { sections: {}, comments: [], history: [] };
}

export function loadIntelState(projectId: string): ProjectIntelState {
  if (typeof window === "undefined") return emptyState();
  try {
    const raw = window.localStorage.getItem(key(projectId));
    if (!raw) return emptyState();
    return JSON.parse(raw) as ProjectIntelState;
  } catch {
    return emptyState();
  }
}

export function saveIntelState(projectId: string, state: ProjectIntelState) {
  window.localStorage.setItem(key(projectId), JSON.stringify(state));
}

export function getSectionState(
  state: ProjectIntelState,
  section: IntelWorkspaceId,
): SectionIntelState {
  return state.sections[section] ?? DEFAULT_SECTION;
}

export function setSectionStatus(
  state: ProjectIntelState,
  section: IntelWorkspaceId,
  status: WorkspaceStatus,
): ProjectIntelState {
  const current = getSectionState(state, section);
  const event: IntelHistoryEvent = {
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
      [section]: { ...current, status },
    },
    history: [event, ...state.history].slice(0, 100),
  };
}

export function bumpSectionVersion(
  state: ProjectIntelState,
  section: IntelWorkspaceId,
  note: string,
): ProjectIntelState {
  const current = getSectionState(state, section);
  const event: IntelHistoryEvent = {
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
  state: ProjectIntelState,
  section: IntelWorkspaceId,
  body: string,
): ProjectIntelState {
  const comment: IntelComment = {
    id: crypto.randomUUID(),
    section,
    body,
    author: "Internal",
    createdAt: new Date().toISOString(),
  };
  const event: IntelHistoryEvent = {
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

export function approvedSectionIds(state: ProjectIntelState): string[] {
  return Object.entries(state.sections)
    .filter(([, value]) => value.status === "approved")
    .map(([id]) => id);
}
