import { after, createEffect, createSignal, untrack } from "@lantharos/adler";
import { bytes, Dialog, notifyError, openDialog, percent, t, Tiles, ToggleTile } from "@lantharos/kontur";
import { host, machineOf, refreshHost } from "../state/machines.ts";
import { ask, attempt } from "../state/request.ts";
import type { Change, Limits, Memory } from "../types.ts";
import { Amount, Chips, Filled } from "./amount.tsx";

const CHIPS = 8;
const GIB = 1024;
const BYTES = 1024 * 1024;
const SETTLES_IN = 250;

/** Memory counts in powers of two and is still called a GB. */
const memorySize = (mb: number) => bytes((mb / GIB) * 1e9);

/** What a machine may take, which is saved a moment after it stops changing. */
function createLimits(id: string, saved: () => Limits) {
  const [chosen, set] = createSignal<Limits | null>(null);
  let cancel = () => {};
  const done = () => set(null);
  const choose = (next: Partial<Limits>) => {
    const limits = { ...(chosen() ?? saved()), ...next };
    set(limits);
    cancel();
    cancel = after(SETTLES_IN, () =>
      ask("change", { id, change: { limits } }).then(
        () => chosen() === limits && done(),
        (error) => {
          done();
          notifyError(error);
        },
      ),
    );
  };
  return { limits: () => chosen() ?? saved(), choose };
}

/** What a machine may take from the computer, and how it behaves. */
export function openSettings(id: string) {
  let known = untrack(() => machineOf(id)!);
  const machine = () => (known = machineOf(id) ?? known);
  const change = (next: Change) => attempt("change", { id, change: next });
  const { limits, choose } = createLimits(id, () => machine().limits);
  const off = () => machine().state === "off";
  const processors = () => limits().processors ?? host().processors;
  const shared = () => limits().memory.kind === "shared";
  const memory = () => {
    const limit = limits().memory;
    return Math.min(limit.kind === "shared" ? Infinity : limit.mb, host().memoryMb);
  };
  const limitMemory = (mb: number, kind: Memory["kind"]) =>
    choose({ memory: mb >= host().memoryMb ? { kind: "shared" } : { kind: kind === "reserved" ? kind : "capped", mb } });
  const amount = (limited: boolean, most: string, using: string | null) => {
    if (using) return t("terrarium-using", { amount: using });
    return limited ? t("terrarium-up-to", { amount: most }) : t("terrarium-no-limit");
  };
  const fixed = () => (off() ? undefined : t("terrarium-settings-off"));
  void refreshHost();
  openDialog((close) => {
    createEffect(() => {
      if (!machineOf(id)) close();
    });
    return (
      <Dialog title={untrack(machine).name} size="medium" onClose={close}>
        <view class="flex-col gap-2">
          {() => {
            const { processors: count, memoryMb } = host();
            return (
              <>
                <Amount
                  label={t("terrarium-processors")}
                  value={() => {
                    const { usage } = machine();
                    return amount(
                      limits().processors !== null,
                      String(processors()),
                      usage && percent(usage.processors / count),
                    );
                  }}
                  current={processors}
                  max={count}
                  choose={(wanted) => choose({ processors: wanted === count ? null : wanted })}
                >
                  <Chips
                    count={count}
                    size={1}
                    height={26}
                    allowed={processors}
                    used={() => machine().usage?.processors ?? null}
                  />
                </Amount>
                <Amount
                  label={t("terrarium-memory")}
                  value={() => {
                    const { usage } = machine();
                    return amount(!shared(), memorySize(memory()), usage && memorySize(usage.memory / BYTES));
                  }}
                  current={() => Math.round(memory() / GIB)}
                  max={Math.round(memoryMb / GIB)}
                  disabled={() => !off()}
                  choose={(size) => limitMemory(size * GIB, limits().memory.kind)}
                >
                  <Chips
                    count={CHIPS}
                    size={memoryMb / CHIPS}
                    height={40}
                    allowed={memory}
                    used={() => {
                      const { usage } = machine();
                      return usage && usage.memory / BYTES;
                    }}
                  />
                </Amount>
              </>
            );
          }}
          <Filled
            label={t("terrarium-storage")}
            value={() => t("terrarium-disk", { used: bytes(machine().disk.used), size: bytes(machine().disk.size) })}
            share={() => machine().disk.used / machine().disk.size}
          />
          {untrack(machine).kind === "windows" && (
            <ToggleTile
              icon="app-window"
              label={t("terrarium-seamless")}
              checked={() => machine().seamless}
              onChange={(seamless) => change({ seamless })}
            />
          )}
          {() => (
            <Tiles columns={2} narrowest={200}>
              <ToggleTile
                icon="lock"
                label={t("terrarium-reserve")}
                hint={fixed()}
                checked={() => limits().memory.kind === "reserved"}
                disabled={() => !off() || shared()}
                onChange={(reserved) => limitMemory(memory(), reserved ? "reserved" : "capped")}
              />
              <ToggleTile
                icon="leaf"
                label={t("terrarium-fresh")}
                hint={fixed()}
                checked={() => machine().fresh}
                disabled={() => !off()}
                onChange={(fresh) => change({ fresh })}
              />
            </Tiles>
          )}
        </view>
      </Dialog>
    );
  });
}
