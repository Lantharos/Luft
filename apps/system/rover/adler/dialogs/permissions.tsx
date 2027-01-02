import { createSignal } from "@lantharos/adler";
import { Button, colors, Dialog, Icon, squeeze, t, type IconName } from "@lantharos/kontur";
import type { DialogState } from "../files/state.ts";
import type { Browser } from "../model.ts";

const people = [
  { who: "owner", icon: "user" },
  { who: "group", icon: "users" },
  { who: "everyone", icon: "globe" },
] as const;

export function Permissions({ app, edit }: { app: Browser; edit: Extract<DialogState, { type: "permissions" }> }) {
  const { entry, identity, owner, group } = edit;
  const [mode, change] = createSignal(edit.mode);
  const rights: { right: "read" | "write" | "open" | "run"; icon: IconName }[] = [
    { right: "read", icon: "eye" },
    { right: "write", icon: "pencil" },
    entry.directory ? { right: "open", icon: "folder-open" } : { right: "run", icon: "play" },
  ];
  const names = { owner, group, everyone: null };
  return (
    <Dialog
      size="medium"
      title={t("rover-properties-permissions")}
      onClose={app.close}
      actions={
        identity ? (
          <>
            <Button label={t("ui-dialog-cancel")} onClick={app.close} />
            <Button
              primary
              label={t("rover-apply-mode")}
              disabled={() => mode() === edit.mode}
              onClick={() => void app.execute({ action: "permissions", uri: entry.uri, mode: mode(), identity })}
            />
          </>
        ) : undefined
      }
    >
      <view class="gap-2">
        {people.map(({ who, icon }, i) => (
          <view
            class="grow w-0 flex-col gap-3 rounded-group bg-raised p-2"
            accessibility={{ role: "group", label: t(`rover-permissions-${who}`) }}
          >
            <view class="flex-col items-center gap-0.5 pt-2.5">
              <Icon name={icon} size={26} color={colors.soft} />
              <view class="text-body font-medium pt-1.5">{t(`rover-permissions-${who}`)}</view>
              <view class="text-caption text-muted truncate">{names[who] ?? " "}</view>
            </view>
            <view class="flex-col gap-1">
              {rights.map(({ right, icon }, j) => {
                const bit = 1 << (8 - i * 3 - j);
                const given = () => !!(mode() & bit);
                return (
                  <view
                    class="h-9 items-center gap-2.5 px-3 rounded-row"
                    style={() => ({
                      background: given() ? colors.accent : colors.control,
                      color: given() ? colors.accentText : colors.muted,
                      opacity: identity ? 1 : 0.6,
                      pressed: identity ? squeeze() : undefined,
                      settle: "smooth",
                    })}
                    accessibility={() => ({
                      role: "switch",
                      label: t("rover-permissions-can", { who, right }),
                      checked: given(),
                      disabled: !identity,
                    })}
                    onClick={() => identity && change((mode) => mode ^ bit)}
                  >
                    <Icon name={icon} size={15} color={() => (given() ? colors.accentText : colors.muted)} />
                    <view class="grow min-w-0 text-body font-medium truncate">{t(`rover-permissions-${right}`)}</view>
                  </view>
                );
              })}
            </view>
          </view>
        ))}
      </view>
      {!identity && owner && <view class="text-body text-muted">{t("rover-properties-owner-only", { owner })}</view>}
    </Dialog>
  );
}
