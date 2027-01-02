import type { PlainMessageId } from "@lantharos/kontur";
import type { Check, CheckName, CheckStatus, Release } from "../commands.ts";

const FIXES: Partial<Record<CheckName, PlainMessageId>> = {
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

/** What to do about a check, unless there’s nothing to do. */
export const suggestedFix = ({ name, status }: Check, release: Release) =>
  status === "passed" && !release.permissions_widened ? undefined : FIXES[name];

const ORDER: Record<CheckStatus, number> = { failed: 0, warning: 1, passed: 2 };

export const byConcern = (checks: Check[]) =>
  [...checks].sort((left, right) => ORDER[left.status] - ORDER[right.status]);
