import type { ProductionArtifact } from "../types";
import { art, slug } from "../util";

export function generateMonitoringArtifacts(input: {
  startupName: string;
}): { artifacts: ProductionArtifact[]; items: string[] } {
  const app = slug(input.startupName);
  const items = [
    "Health endpoints",
    "Metrics",
    "Prometheus",
    "Grafana",
    "OpenTelemetry",
    "Logs strategy",
  ];

  const artifacts = [
    art(
      "production/monitoring/health.ts",
      "health",
      "monitoring",
      [
        `/** Health endpoints — generated monitoring package */`,
        `export function healthHandler() {`,
        `  return { status: "ok", service: "${app}", checks: ["db", "redis", "queue"] };`,
        `}`,
        ``,
        `export function readyHandler() {`,
        `  return { ready: true };`,
        `}`,
        ``,
      ].join("\n"),
      ["monitoring"],
    ),
    art(
      "production/monitoring/metrics.ts",
      "metrics",
      "monitoring",
      [
        `/** Application metrics surface */`,
        `export const metricNames = [`,
        `  "http_requests_total",`,
        `  "http_request_duration_seconds",`,
        `  "db_query_duration_seconds",`,
        `  "queue_jobs_total",`,
        `] as const;`,
        ``,
      ].join("\n"),
      ["monitoring"],
    ),
    art(
      "production/monitoring/prometheus.yml",
      "prometheus",
      "monitoring",
      [
        `global:`,
        `  scrape_interval: 15s`,
        `scrape_configs:`,
        `  - job_name: "${app}"`,
        `    static_configs:`,
        `      - targets: ["app:3000"]`,
        `    metrics_path: /metrics`,
        ``,
      ].join("\n"),
      ["prometheus"],
    ),
    art(
      "production/monitoring/grafana-dashboard.json",
      "grafana",
      "monitoring",
      JSON.stringify(
        {
          title: `${input.startupName} Production`,
          panels: [
            { title: "Request rate", type: "graph", target: "http_requests_total" },
            { title: "Latency", type: "graph", target: "http_request_duration_seconds" },
            { title: "DB", type: "graph", target: "db_query_duration_seconds" },
          ],
        },
        null,
        2,
      ) + "\n",
      ["grafana"],
    ),
    art(
      "production/monitoring/otel-collector.yaml",
      "otel",
      "monitoring",
      [
        `receivers:`,
        `  otlp:`,
        `    protocols:`,
        `      http:`,
        `exporters:`,
        `  logging:`,
        `    loglevel: info`,
        `service:`,
        `  pipelines:`,
        `    traces:`,
        `      receivers: [otlp]`,
        `      exporters: [logging]`,
        ``,
      ].join("\n"),
      ["otel"],
    ),
    art(
      "production/monitoring/LOGS.md",
      "logs",
      "monitoring",
      [
        `# Logs Strategy`,
        "",
        "- Structured JSON logs",
        "- Correlation via OpenTelemetry trace ids",
        "- Retain production logs per security policy",
        "- Never log secrets or PII raw values",
        "",
      ].join("\n"),
      ["logging"],
    ),
  ];

  return { artifacts, items };
}
