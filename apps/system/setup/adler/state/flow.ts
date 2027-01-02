import { createMemo, createSignal, untrack } from "@lantharos/adler";
import { computer, type Phase } from "../commands.ts";
import { opened } from "../sample/app.ts";

const live = ["region", "network", "owner", "organization", "destination", "account", "finishing"] as const;
const flows = {
  live,
  installed: live,
  unclaimed: ["welcome", "region", "network", "account"],
  "first-boot": ["network-type", "secure-boot", "sign-in", "ready"],
  handover: ["secure-boot", "handed-over"],
} as const satisfies Record<Phase, readonly string[]>;

export type Step = (typeof flows)[Phase][number];

/** Steps nobody goes back from, as what they did is done. */
const FINAL: Step[] = ["account", "finishing", "ready", "handed-over"];

const { phase, onCable, newNetworks, trust, fingerprint, securityKey } = untrack(computer);
export { phase };

const [left, leaveOut] = createSignal<Partial<Record<Step, boolean>>>({
  network: onCable,
  organization: true,
  "network-type": !newNetworks.length,
  "secure-boot": trust?.secureBoot !== "on" || trust.key === "enrolled" || !trust.keyAvailable,
  "sign-in": !fingerprint && !securityKey,
});

/** Leaves a step out, or puts it back in. */
export const skip = (step: Step, skipped = true) => leaveOut((left) => ({ ...left, [step]: skipped }));

const order: readonly Step[] = flows[phase];
const steps = createMemo(() => order.filter((step) => !left()[step]));
export const [step, goTo] = createSignal<Step>(untrack(steps)[0]!);
export const index = createMemo(() => order.indexOf(step()));

const beside = (by: number) => untrack(() => steps()[steps().indexOf(step()) + by]);
export const next = () => goTo(beside(1)!);
export const back = () => goTo(beside(-1)!);
export const canGoBack = createMemo(() => {
  const at = steps().indexOf(step());
  if (at <= 0 || steps()[at - 1] === "welcome") return false;
  return phase === "unclaimed" || !FINAL.includes(step());
});

/** Whether whoever sits here got as far as this step, or past it. */
export const reached = (asked: Step) => index() >= order.indexOf(asked);

if (opened) goTo(opened as Step);
