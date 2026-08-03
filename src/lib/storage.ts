const PROJECT_KEY = "n0ro_project_id";

export function getStoredProjectId(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(PROJECT_KEY);
}

export function storeProjectId(id: string): void {
  window.localStorage.setItem(PROJECT_KEY, id);
}

export function clearStoredProjectId(): void {
  window.localStorage.removeItem(PROJECT_KEY);
}
