import type { CheckResult, Release } from "./types";

const FIXES: Partial<Record<CheckResult["name"], string>> = {
  namespace: "developer-fix-namespace",
  version: "developer-fix-version",
  platforms: "developer-fix-platforms",
  files: "developer-fix-files",
  attestation: "developer-fix-attestation",
  listing: "developer-fix-listing",
  permissions: "developer-fix-permissions",
  impersonation: "developer-fix-impersonation",
  licence: "developer-fix-licence",
};

export function suggestedFix(check: CheckResult, release: Pick<Release, "permissions_widened">) {
  return check.status === "passed" && !release.permissions_widened ? undefined : FIXES[check.name];
}

const ORDER: Record<CheckResult["status"], number> = { failed: 0, warning: 1, passed: 2 };

export const byConcern = (checks: CheckResult[]) =>
  [...checks].sort((left, right) => ORDER[left.status] - ORDER[right.status]);

export function readable(detail: unknown): [string, string][] | null {
  if (!detail || typeof detail !== "object" || Array.isArray(detail)) return null;
  const pairs: [string, string][] = [];
  for (const [key, value] of Object.entries(detail)) {
    const flat = Array.isArray(value) ? value : [value];
    if (flat.some((item) => item !== null && typeof item === "object")) return null;
    pairs.push([key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, " "), flat.join(", ")]);
  }
  return pairs;
}
