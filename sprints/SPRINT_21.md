# N0RO — SPRINT_21
## Cursor Package Generator

Converts an approved Project Specification into an incremental AI development workspace for Cursor.

### Rules
- Input: Project Specification only (+ UAG session for artifact channel)
- Never read Engineering Brain / Requirements / Blueprint directly
- Never generate application code
- All artifacts via Universal Artifact Generator

### Output
`cursor-package/` with MASTER_PROMPT, PROJECT_CONTEXT, ARCHITECTURE, CODING_STANDARDS, SPRINTS/, CHECKLISTS/, VERIFICATION/, PROGRESS, RECOVERY, `.cursor/` AI guidance, cursor-package.json
