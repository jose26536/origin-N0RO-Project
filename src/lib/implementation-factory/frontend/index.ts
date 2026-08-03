import type { FrontendPackagePayload } from "@/lib/frontend-package";
import type { GeneratedFile } from "../types";
import { changeToken, fileId, kebab, pascal } from "../util";

/** Pages, components, layouts, forms, state, hooks, routing from Frontend Package. */
export function generateFrontendFiles(
  frontend: FrontendPackagePayload,
): GeneratedFile[] {
  const files: GeneratedFile[] = [];

  for (const layout of frontend.layouts) {
    const Name = pascal(layout.name);
    const path = `implementation/src/frontend/layouts/${kebab(layout.name)}.tsx`;
    files.push({
      id: fileId(path),
      path,
      language: "tsx",
      moduleId: null,
      layer: "frontend",
      kind: "layout",
      sourceIds: [layout.id, ...layout.screenIds],
      changeToken: changeToken([layout.id, layout.kind]),
      content: [
        `/** Layout ${layout.name} (${layout.id}) — ${layout.purpose} */`,
        `export function ${Name}Layout(props: { children?: unknown }) {`,
        `  return {`,
        `    kind: "${layout.kind}",`,
        `    name: "${layout.name}",`,
        `    children: props.children ?? null,`,
        `  };`,
        `}`,
        ``,
      ].join("\n"),
    });
  }

  for (const screen of frontend.screens) {
    const Name = pascal(screen.name);
    const path = `implementation/src/frontend/pages/${kebab(screen.name)}.tsx`;
    files.push({
      id: fileId(path),
      path,
      language: "tsx",
      moduleId: null,
      layer: "frontend",
      kind: "page",
      sourceIds: [
        screen.id,
        ...screen.sourceUseCaseIds,
        ...screen.sourceResourceIds,
      ],
      changeToken: changeToken([screen.id, screen.kind, screen.layout]),
      content: [
        `/** Page ${screen.name} (${screen.id}) — ${screen.purpose} */`,
        `export function ${Name}Page() {`,
        `  return {`,
        `    id: "${screen.id}",`,
        `    kind: "${screen.kind}",`,
        `    layout: "${screen.layout}",`,
        `    requiresAuth: ${screen.requiresAuth},`,
        `    permissions: ${JSON.stringify(screen.permissions)},`,
        `  };`,
        `}`,
        ``,
      ].join("\n"),
    });

    if (screen.kind === "form") {
      const formPath = `implementation/src/frontend/forms/${kebab(screen.name)}-form.tsx`;
      files.push({
        id: fileId(formPath),
        path: formPath,
        language: "tsx",
        moduleId: null,
        layer: "frontend",
        kind: "form",
        sourceIds: [screen.id],
        changeToken: changeToken([screen.id, "form"]),
        content: [
          `/** Form for ${screen.name} */`,
          `export function ${Name}Form(props: { onSubmit?: (values: Record<string, string>) => void }) {`,
          `  return {`,
          `    screenId: "${screen.id}",`,
          `    submit: props.onSubmit,`,
          `  };`,
          `}`,
          ``,
        ].join("\n"),
      });
    }
  }

  for (const component of frontend.components) {
    const Name = pascal(component.name);
    const path = `implementation/src/frontend/components/${kebab(component.name)}.tsx`;
    files.push({
      id: fileId(path),
      path,
      language: "tsx",
      moduleId: null,
      layer: "frontend",
      kind: "component",
      sourceIds: [component.id, ...component.screenIds],
      changeToken: changeToken([component.id, component.kind]),
      content: [
        `/** Component ${component.name} (${component.id}) — ${component.purpose} */`,
        `export function ${Name}() {`,
        `  return { kind: "${component.kind}", name: "${component.name}", screenIds: ${JSON.stringify(component.screenIds)} };`,
        `}`,
        ``,
      ].join("\n"),
    });
  }

  files.push({
    id: fileId("implementation/src/frontend/state/store.ts"),
    path: "implementation/src/frontend/state/store.ts",
    language: "typescript",
    moduleId: null,
    layer: "frontend",
    kind: "state",
    sourceIds: ["frontend-state"],
    changeToken: changeToken([
      "state",
      frontend.architecture?.stateManagement?.offlineStrategy ?? "default",
    ]),
    content: [
      `/** State management — ${frontend.architecture?.stateManagement?.offlineStrategy ?? "approved frontend architecture"} */`,
      `export type AppState = {`,
      `  route: string;`,
      `  authenticated: boolean;`,
      `};`,
      ``,
      `export function createInitialState(): AppState {`,
      `  return { route: "/", authenticated: false };`,
      `}`,
      ``,
    ].join("\n"),
  });

  files.push({
    id: fileId("implementation/src/frontend/hooks/useAppState.ts"),
    path: "implementation/src/frontend/hooks/useAppState.ts",
    language: "typescript",
    moduleId: null,
    layer: "frontend",
    kind: "hook",
    sourceIds: ["frontend-hooks"],
    changeToken: changeToken(["hooks"]),
    content: [
      `import { createInitialState, type AppState } from "../state/store";`,
      ``,
      `export function useAppState(): AppState {`,
      `  return createInitialState();`,
      `}`,
      ``,
    ].join("\n"),
  });

  files.push({
    id: fileId("implementation/src/frontend/routing/routes.ts"),
    path: "implementation/src/frontend/routing/routes.ts",
    language: "typescript",
    moduleId: null,
    layer: "frontend",
    kind: "routing",
    sourceIds: frontend.screens.map((s) => s.id),
    changeToken: changeToken(frontend.screens.map((s) => s.id)),
    content: [
      `/** Routing table from Frontend Package screens */`,
      `export const routes = [`,
      ...frontend.screens.map(
        (s) =>
          `  { path: "/${kebab(s.name)}", screenId: "${s.id}", requiresAuth: ${s.requiresAuth} },`,
      ),
      `] as const;`,
      ``,
    ].join("\n"),
  });

  return files;
}
