import type {
  BuildWorkerId,
  DiscoveredModule,
  WorkerAssignment,
} from "../types";

const WORKERS: Array<{ id: BuildWorkerId; name: string; lanes: string[] }> = [
  {
    id: "cursor-a",
    name: "Cursor Worker A",
    lanes: ["auth", "authentication", "session", "login"],
  },
  {
    id: "cursor-b",
    name: "Cursor Worker B",
    lanes: ["project", "workspace", "org", "tenant"],
  },
  {
    id: "cursor-c",
    name: "Cursor Worker C",
    lanes: ["pay", "payment", "billing", "stripe", "invoice"],
  },
  {
    id: "cursor-d",
    name: "Cursor Worker D",
    lanes: ["notif", "notification", "email", "sms", "push"],
  },
];

/** Route modules to parallel Cursor workers — execution only. */
export function routeWorkers(modules: DiscoveredModule[]): WorkerAssignment[] {
  const now = new Date().toISOString();
  const assignments: WorkerAssignment[] = [];
  let roundRobin = 0;

  for (const mod of modules) {
    const worker =
      WORKERS.find((w) =>
        w.lanes.some((lane) => mod.name.toLowerCase().includes(lane)),
      ) ?? WORKERS[roundRobin % WORKERS.length]!;
    roundRobin++;

    const parallelGroup = WORKERS.findIndex((w) => w.id === worker.id);

    assignments.push({
      id: crypto.randomUUID(),
      version: 1,
      workerId: worker.id,
      workerName: worker.name,
      moduleId: mod.id,
      moduleName: mod.name,
      status: "pending",
      parallelGroup,
      assignedAt: now,
      completedAt: null,
      auditableNote: `Assigned ${mod.name} → ${worker.name} (parallel group ${parallelGroup})`,
    });
  }

  return assignments;
}
