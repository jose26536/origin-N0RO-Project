# N0RO — SPRINT_20
## Project Assembly Engine (+ QA Package prerequisite)

Assembles approved architecture packages into one Project Specification.
Never generates code, prompts, or regenerates packages.
QA Package is a lean prerequisite package so assembly inputs are complete.

### Delivered
- `src/lib/qa-package/` — surface discovery + UAG artifacts
- `src/lib/project-assembly/` — merger, validators, dependency graph, tree, readiness, roadmap, exports, actions, UI
- Prisma: `QaPackageSession`, `ProjectAssemblySession`
- Blueprint modes: **QA Package**, **Project Specification**

### Artifacts (via UAG only)
`project-specification/{README,overview,architecture,modules,dependencies,roadmap,folder-structure,validation,readiness}.md` + `project-specification.json`
