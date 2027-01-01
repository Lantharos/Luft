import { createMemo, createSignal, feed } from "@lantharos/adler";

const flows = {
  live: ["region", "network", "owner", "destination", "account", "finishing"],
  unclaimed: ["welcome", "region", "network", "account"],
  "first-boot": ["network-type", "sign-in", "ready"],
  handover: ["handed-over"],
} as const;

export type Step = (typeof flows)[keyof typeof flows][number];

const launch = feed<string[]>("setup.launch");
const phase = createMemo(() => (launch()?.[0] ?? "live") as keyof typeof flows);
const steps = createMemo<readonly Step[]>(() => flows[phase()]);
const [moved, move] = createSignal<number | null>(null);

export const index = createMemo(() => moved() ?? Math.max(0, steps().indexOf((launch()?.[1] ?? "") as Step)));
export const step = createMemo(() => steps()[index()]!);
export const next = () => move(Math.min(steps().length - 1, index() + 1));
export const back = () => move(index() - 1);
const final: Step[] = ["finishing", "ready", "handed-over", "account"];
export const canGoBack = createMemo(() => index() > 0 && !final.includes(step()));
