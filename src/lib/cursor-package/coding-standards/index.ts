import type { ProjectSpecification } from "@/lib/project-assembly";
import type { CodingStandardsDoc } from "../types";

/** Coding standards derived only from Project Specification architecture. */
export function buildCodingStandards(
  specification: ProjectSpecification,
): CodingStandardsDoc {
  const folders = specification.folderStructure.map((f) => f.path);
  return {
    naming: [
      "Use clear domain names from Project Specification modules",
      "Sprint ids remain SPRINT_NNN",
      "Module folders slugify assembled module names",
      "Never invent module names not present in the Project Specification",
    ],
    folderStructure: [
      "Respect Project Specification folder tree exclusively",
      ...folders.map((p) => `Keep ${p} as architecture boundary`),
      "Do not create parallel trees outside project/",
    ],
    architecture: [
      specification.architecture.summary,
      "Layer order: Backend → Database → API → Frontend → QA",
      ...specification.architecture.layers.map(
        (l) => `${l.name}: ${l.responsibilities.join("; ")}`,
      ),
    ],
    patterns: [
      "Implement one sprint at a time",
      "Review after each sprint before starting the next",
      "Honor sprint dependsOn / produces / blocks relationships",
      "Prefer small, reviewable changes over large rewrites",
    ],
    testing: [
      "Every sprint must run: npm install, npm run lint, npm test, npm run build",
      "Add tests only for behavior introduced in the current sprint",
      "Do not delete prior sprint coverage without an explicit task",
    ],
    security: [
      "Respect auth and ownership boundaries from the Project Specification",
      "Never commit secrets, tokens, or credentials",
      "Do not weaken protected module boundaries",
    ],
    performance: [
      "Avoid unbounded queries or lists without pagination where API resources imply lists",
      "Keep hot paths within the current sprint module boundaries",
    ],
    documentation: [
      "Update sprint acceptance checkmarks as work completes",
      "Document architectural decisions in project/docs when boundaries change",
      "Keep MASTER_PROMPT and PROJECT_CONTEXT as source of truth — do not contradict them",
    ],
    gitConventions: [
      "One sprint = one logical merge unit when possible",
      "Commit messages reference SPRINT_NNN and task ids",
      "Never force-push protected branches",
      "Do not amend published history",
    ],
  };
}
