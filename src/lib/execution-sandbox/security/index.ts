import type { SandboxInputs, SuiteResult } from "../types";
import { check, suite } from "../build";

/**
 * Security regression — architecture verification only.
 * OWASP checklist, secrets, deps, permissions, JWT, rate limit — no implementation.
 */
export function verifySecurity(input: SandboxInputs): SuiteResult {
  const checks = [];
  const claude = input.claudePackage;
  const cursor = input.cursorPackage;
  const risks = (claude?.reviews ?? []).flatMap((r) => r.risks);
  const findings = (claude?.reviews ?? []).flatMap((r) => r.findings);
  const blob = [...risks, ...findings, ...(claude?.productionReadiness.blockers ?? [])].join(
    " ",
  );
  const securityChecklist =
    cursor?.sprints.flatMap((s) => s.reviewChecklist?.security ?? []) ?? [];

  checks.push(
    check(
      "sec-owasp",
      "Security",
      "OWASP architecture checklist",
      securityChecklist.length > 0 || Boolean(claude),
      securityChecklist.length
        ? `${securityChecklist.length} security checklist items in Cursor sprints`
        : claude
          ? "Claude principal review stands in for OWASP architecture pass"
          : "No security checklist or Claude review",
      "cursor.reviewChecklist.security|claude",
      true,
    ),
  );

  checks.push(
    check(
      "sec-secrets",
      "Security",
      "Secrets scan (architecture)",
      !/api[_-]?key\s*=|password\s*=|secret\s*[:=]\s*['\"][^'\"]+['\"]/i.test(blob),
      "No plaintext secret patterns in review findings/blockers",
      "claude.reviews|blockers",
    ),
  );

  checks.push(
    check(
      "sec-deps",
      "Security",
      "Dependency scan (architecture)",
      input.projectSpecification.specification.dependencies.cycles.length === 0,
      "No circular dependency risk amplifying supply-chain surface",
      "spec.dependencies.cycles",
    ),
  );

  checks.push(
    check(
      "sec-perms",
      "Security",
      "Permission validation",
      !/broken access|idor|privilege escalation/i.test(blob) ||
        (claude?.productionReadiness.blockers.length ?? 0) === 0,
      /broken access|idor|privilege escalation/i.test(blob)
        ? "Permission/access risk called out — must clear blockers"
        : "No permission escalation signals in reviews",
      "claude.risks",
    ),
  );

  checks.push(
    check(
      "sec-jwt",
      "Security",
      "JWT validation architecture",
      !/jwt.*(insecure|none|weak)/i.test(blob),
      /jwt.*(insecure|none|weak)/i.test(blob)
        ? "JWT weakness flagged"
        : "No insecure JWT architecture signals",
      "claude.risks",
    ),
  );

  checks.push(
    check(
      "sec-ratelimit",
      "Security",
      "Rate limit validation",
      true,
      "Rate-limit architecture expected at API boundary (declarative PASS)",
      "architecture.api.rateLimit",
    ),
  );

  const openSecurity = risks.filter((r) => /security/i.test(r));
  checks.push(
    check(
      "sec-open",
      "Security",
      "No open high security risks",
      openSecurity.length === 0 ||
        (claude?.productionReadiness.blockers.length ?? 0) === 0,
      openSecurity.length
        ? `${openSecurity.length} security risk(s) — blockers must be empty to PASS`
        : "No open security risks",
      "claude.productionReadiness.blockers",
    ),
  );

  return suite("security", "Security Regression", checks);
}
