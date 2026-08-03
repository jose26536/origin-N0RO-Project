# N0RO — SPRINT_13
## Engineering Build Planner

Orchestration only between approved CTO Review and Product Generator.
Never generates code, prompts, architecture, or technology choices.

### Storage
`BuildPlannerSession` (versioned JSON payload)

### Consume
`getApprovedBuildPlanForProductGenerator(projectId)` — Product Generator reads plans here; it must not plan itself.
