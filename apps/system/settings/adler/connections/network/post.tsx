import { createEffect, createSignal, onCleanup, untrack } from "@lantharos/adler";
import { Button, Dialog, Icon, IconButton, Spinner, colors, t } from "@luft/porcelain";
import type { Firewall } from "../../../src/lib/bindings";
import { read, change } from "../../controls";
import { computer, setDialog } from "../../sections/shared";
import { close, run, Action } from "../common";

const devices = () => read<[string, string][]>("post.devices");

function pair() {
  const known = new Set(devices().map(([id]) => id));
  setDialog(() => () => {
    const [name, setName] = createSignal(untrack(() => read<string>("post.name") || computer().name));
    const [pin, show] = createSignal("");
    const [error, fail] = createSignal("");
    run<{ alias: string }>("postState", undefined, (state) => setName(state.alias), undefined, fail);
    run<string>("startPairing", undefined, show, undefined, fail);
    onCleanup(() => run("stopPairing", undefined, undefined, undefined, () => {}));
    createEffect(() => {
      if (devices().some(([id]) => !known.has(id))) untrack(close);
    });
    return (
      <Dialog
        title={t("settings-post-pair")}
        onClose={close}
        actions={<Button label={t("settings-post-cancel")} onClick={close} />}
      >
        <view class="text-sm">{() => t("settings-post-pair.description", { name: name() })}</view>
        {() =>
          error() ? (
            <view class="text-sm">{error()}</view>
          ) : pin() ? (
            <view class="flex-col gap-2 items-center">
              <view class="text-[32px] font-semibold tabular-nums">{pin}</view>
              <view class="gap-2 items-center text-[13px] text-muted">
                <Spinner />
                {t("settings-post-pair-waiting")}
              </view>
            </view>
          ) : (
            <view class="justify-center">
              <Spinner />
            </view>
          )
        }
      </Dialog>
    );
  });
}

export function Nearby({ network, reload }: { network: () => Firewall["networks"][number] | undefined; reload: () => void }) {
  const disabled = () => read("post.visibility") === "no-one" || computer().preview;
  const add = t("settings-post-add");
  const link = t("settings-post-localsend-link");
  return (
    <>
      <view class="mt-7 mb-3 px-2 text-[15px] font-semibold">{t("settings-post-devices")}</view>
      <view class="flex-col bg-raised rounded-[16px]">
        {() => {
          const current = network();
          if (disabled() || !current || current.networkType === "home") return;
          return (
            <view class="gap-2 items-center px-3.5 py-3">
              <view class="text-sm grow min-w-0 truncate">{t("settings-post-public", { network: current.name })}</view>
              <Action
                op="classify"
                label={t("settings-post-make-home")}
                data={() => ({ connection: current.connection, networkType: "home" })}
                done={reload}
              />
            </view>
          );
        }}
        {() =>
          devices().map(([id, name]) => (
            <view class="items-center gap-3 px-3.5 h-[52px]">
              <Icon name="monitor-smartphone" size={18} color={colors.muted} />
              <view class="grow min-w-0 text-sm truncate">{name}</view>
              {!computer().preview && (
                <IconButton
                  icon="x"
                  label={t("settings-post-remove", { device: name })}
                  onClick={() => change({ "post.devices": devices().filter(([other]) => other !== id) })}
                />
              )}
            </view>
          ))
        }
        <view
          class="items-center gap-3 px-3.5 h-[52px] rounded-[16px]"
          style={() => ({ opacity: disabled() ? 0.45 : 1, hover: disabled() ? undefined : { background: colors.hover } })}
          accessibility={() => ({ role: "button", label: add, disabled: disabled() })}
          onClick={() => {
            if (!disabled()) pair();
          }}
        >
          <Icon name="plus" size={18} />
          <view class="grow text-sm">{add}</view>
          <Icon name="chevron-right" size={14} color={colors.muted} />
        </view>
      </view>
      <view class="mt-4 px-2 gap-1 flex-wrap text-[13px]">
        <view class="text-muted">{t("settings-post-localsend")}</view>
        {!computer().preview && (
          <view
            class="font-medium"
            style={() => ({ color: colors.accent })}
            accessibility={{ role: "link", label: link }}
            onClick={() => run("getLocalsend")}
          >
            {link}
          </view>
        )}
      </view>
    </>
  );
}
