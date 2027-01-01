import { bytes, Dialog, openDialog, percent, t, Tiles, ToggleTile } from "@luft/kontur";
import { host } from "../sample.ts";
import { change, machines } from "../state.ts";
import type { Limits } from "../types.ts";
import { Amount, Chips, Filled } from "./amount.tsx";

const CHIPS = 8;
const GB = 1e9;

/** What a machine may take from the computer, and how it behaves. */
export function openSettings(id: string) {
  const machine = () => machines().find((each) => each.id === id)!;
  const limits = () => machine().limits;
  const limit = (next: Partial<Limits>) => change(id, { limits: { ...limits(), ...next } });
  const off = () => machine().state === "off";
  const processors = () => limits().processors ?? host.processors;
  const memory = () => limits().memory ?? host.memory;
  const live = () => machine().state === "running" || machine().state === "paused";
  const amount = (limited: boolean, most: string, using: string) =>
    live()
      ? t("terrarium-using", { amount: using })
      : limited
        ? t("terrarium-up-to", { amount: most })
        : t("terrarium-no-limit");
  const fixed = off() ? undefined : t("terrarium-settings-off");
  openDialog((close) => (
    <Dialog title={machine().name} size="medium" onClose={close}>
      <view class="flex-col gap-2">
        <Amount
          label={t("terrarium-processors")}
          value={() => amount(limits().processors !== null, String(processors()), percent(machine().usage.processors))}
          current={processors}
          max={host.processors}
          choose={(count) => limit({ processors: count === host.processors ? null : count })}
        >
          <Chips
            count={host.processors}
            size={1}
            height={26}
            allowed={processors}
            used={() => (live() ? machine().usage.processors * host.processors : null)}
          />
        </Amount>
        <Amount
          label={t("terrarium-memory")}
          value={() => amount(limits().memory !== null, bytes(memory() * GB), bytes(machine().usage.memory * GB))}
          current={memory}
          max={host.memory}
          disabled={() => !off()}
          choose={(size) =>
            limit(size === host.memory ? { memory: null, reserved: false } : { memory: size })
          }
        >
          <Chips
            count={CHIPS}
            size={host.memory / CHIPS}
            height={40}
            allowed={memory}
            used={() => (live() ? machine().usage.memory : null)}
          />
        </Amount>
        <Filled
          label={t("terrarium-storage")}
          value={() => t("terrarium-disk", { used: bytes(machine().disk.used * GB), size: bytes(machine().disk.size * GB) })}
          share={() => machine().disk.used / machine().disk.size}
        />
        {machine().kind === "windows" && (
          <ToggleTile
            icon="app-window"
            label={t("terrarium-seamless")}
            checked={() => machine().seamless}
            onChange={(seamless) => change(id, { seamless })}
          />
        )}
        <Tiles columns={2} narrowest={200}>
          <ToggleTile
            icon="lock"
            label={t("terrarium-reserve")}
            hint={fixed}
            checked={() => limits().reserved}
            disabled={() => !off() || limits().memory === null}
            onChange={(reserved) => limit({ reserved })}
          />
          <ToggleTile
            icon="leaf"
            label={t("terrarium-fresh")}
            hint={fixed}
            checked={() => machine().fresh}
            disabled={() => !off()}
            onChange={(fresh) => change(id, { fresh })}
          />
        </Tiles>
      </view>
    </Dialog>
  ));
}
