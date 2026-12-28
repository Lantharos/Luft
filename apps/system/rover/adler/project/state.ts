import { batch, createEffect, createMemo, createSignal, feed, onCleanup, post, untrack } from "@lantharos/adler";
import { t } from "@luft/porcelain";

export interface Project {
  name: string;
  address: string;
  key: string;
}
interface Report {
  branch: string | null;
  ahead: number | null;
  behind: number | null;
  files: Record<string, string>;
}
interface Diff {
  text: string;
  truncated: boolean;
}
interface Reply {
  id: number;
  error?: string;
  value?: Report | Diff;
}
type Request =
  | { action: "trust" | "status" | "sync" }
  | { action: "diff"; file: string }
  | { action: "commit"; files: string[]; message: string };
let sequence = 0;

export function repository(project: Project) {
  const replies = feed<Reply>("rover.vcs");
  const [pending, setPending] = createSignal<Request["action"] | null>(null);
  const [error, setError] = createSignal("");
  const [status, update] = createSignal<Report | null>(null);
  const [file, select] = createSignal<string | null>(null);
  const [diff, preview] = createSignal<Diff | null>(null);
  const [chosen, mark] = createSignal(new Set<string>());
  const [message, setMessage] = createSignal("");
  const [confirmSync, setConfirmSync] = createSignal(false);
  const files = createMemo(() => Object.entries(status()?.files ?? {}));
  const conflicted = createMemo(() => files().some(([, state]) => state === "conflicted"));
  const all = createMemo(() => !!files().length && chosen().size === files().length);
  const busy = () => !!pending();
  let active = 0;
  function request(command: Request) {
    if (busy()) return;
    setPending(command.action);
    setError("");
    active = ++sequence;
    post("rover.vcs", { id: active, key: project.key, ...command });
  }
  onCleanup(() => post("rover.vcs.end", null));
  createEffect(() => {
    const reply = replies();
    if (!reply || reply.id !== active) return;
    const action = untrack(pending);
    batch(() => {
      setPending(null);
      setConfirmSync(false);
      if (reply.error !== undefined) {
        setError(reply.error.startsWith("rover-") ? t(reply.error) : reply.error || t("rover-vcs-attention"));
        return;
      }
      const value = reply.value!;
      if ("text" in value) {
        preview(value);
        return;
      }
      update(value);
      mark(new Set());
      select(null);
      preview(null);
      if (action === "commit") setMessage("");
    });
  });
  function show(path: string) {
    if (busy()) return;
    select(path);
    preview(null);
    request({ action: "diff", file: path });
  }
  function toggle(path: string) {
    if (busy()) return;
    const next = new Set(chosen());
    if (next.has(path)) next.delete(path);
    else next.add(path);
    mark(next);
  }
  const toggleAll = () => {
    if (!busy()) mark(new Set(all() ? [] : files().map(([name]) => name)));
  };
  const canCommit = () => !busy() && !conflicted() && chosen().size > 0 && !!message().trim();
  function commit() {
    if (canCommit()) request({ action: "commit", message: message().trim(), files: [...chosen()] });
  }
  return {
    pending,
    busy,
    error,
    status,
    files,
    chosen,
    all,
    toggleAll,
    toggle,
    show,
    file,
    diff,
    message,
    setMessage,
    canCommit,
    commit,
    conflicted,
    request,
    confirmSync,
    setConfirmSync,
  };
}
export type Repository = ReturnType<typeof repository>;
