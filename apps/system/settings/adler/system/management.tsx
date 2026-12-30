import { Group } from "../controls";
import { createEffect, createSignal, feed, onCleanup, post } from "@lantharos/adler";
import { Button, Dialog, Icon, Scroll, TextField, formats, t } from "@luft/porcelain";
import { describe } from "../../../../../packages/web/organization/managed";
import type { Joining, Member, Policy, Stick } from "../../../../../packages/web/organization/bridge/bindings";
import { jump } from "../sections/shared";
import { NavTile } from "../visual/navigation";
import { close, openDialog, task } from "./action";

const management = feed<{ policy: Policy; member: Member | null; erasable: boolean }>("settings.management");
const stick = feed<Stick | null>("settings.stick");
const managed = describe(t, (seconds) => {
  const parts = [
    ["day", Math.floor(seconds / 86400)],
    ["hour", Math.floor((seconds % 86400) / 3600)],
    ["minute", Math.floor((seconds % 3600) / 60)],
    ["second", seconds % 60],
  ] as const;
  const units = parts
    .filter(([, n]) => n > 0)
    .map(([unit, n]) => new Intl.NumberFormat(formats, { style: "unit", unit, unitDisplay: "long" }).format(n));
  return new Intl.ListFormat(formats, { type: "unit" }).format(units);
});

function decisions(lines: string[], empty: string) {
  if (!lines.length) return <view class="text-sm text-muted">{empty}</view>;
  return (
    <view class="flex-col min-h-0" style={{ height: Math.min(300, lines.length * 44) }}>
      <Scroll>
        <view class="flex-col gap-2.5">
          {lines.map((line) => (
            <view class="text-sm">{line}</view>
          ))}
        </view>
      </Scroll>
    </view>
  );
}

function showManagement() {
  openDialog(() => {
    const job = task();
    return () => {
      const { policy, member } = management()!;
      const name = policy.organization.name;
      const title = name
        ? t("settings-about-managed-title", { organization: name })
        : t("settings-about-managed-title-unnamed");
      const organization = member?.name;
      const leave = () =>
        organization &&
        job.run<boolean>(
          {
            action: "leave",
            title: t("settings-about-leave-choose", { organization }),
            files: t("settings-about-leave-files"),
          },
          (left) => {
            if (left) close();
          },
        );
      return (
        <Dialog
          title={title}
          size="medium"
          onClose={job.finish}
          actions={
            <>
              {organization && (
                <Button label={t("settings-about-leave", { organization })} busy={job.busy} onClick={leave} />
              )}
              <Button label={t("settings-about-done")} primary disabled={job.busy} onClick={job.finish} />
            </>
          }
        >
          {decisions(managed(policy), t("settings-about-managed-nothing"))}
          {job.message}
        </Dialog>
      );
    };
  });
}

export function ManagedTile() {
  return () => {
    const policy = management()?.policy;
    if (!policy) return;
    const organization = policy.organization.name;
    if (!organization && !managed(policy).length) return;
    const title = organization ? t("settings-about-managed", { organization }) : t("settings-about-managed-unnamed");
    return <NavTile icon="building-2" title={title} tint="system" onClick={showManagement} />;
  };
}

function confirmJoin({ name: organization, policy, text }: Joining) {
  openDialog(() => {
    const job = task();
    return (
      <Dialog
        title={t("settings-about-join-title", { organization })}
        size="medium"
        onClose={job.finish}
        actions={
          <>
            <Button label={t("settings-about-cancel")} disabled={job.busy} onClick={job.finish} />
            <Button
              label={t("settings-about-join-confirm")}
              primary
              busy={job.busy}
              onClick={() => job.run({ action: "join", text })}
            />
          </>
        }
      >
        <view class="text-sm text-muted">{t("settings-about-join-decides", { organization })}</view>
        {decisions(managed(policy), t("settings-about-join-nothing", { organization }))}
        {job.message}
      </Dialog>
    );
  });
}

function join() {
  openDialog(() => {
    const [code, setCode] = createSignal("");
    const job = task();
    post("settings.enrollment", true);
    onCleanup(() => post("settings.enrollment", false));
    createEffect(() => {
      const item = stick();
      if (!item || job.busy()) return;
      if (item.kind === "valid") confirmJoin(item);
      else job.fail(item.problem);
    });
    const look = () => {
      if (code().trim()) job.run({ action: "enrollment", code: code().trim() }, confirmJoin);
    };
    return (
      <Dialog
        title={t("settings-about-join")}
        onClose={job.finish}
        actions={
          <>
            <Button label={t("settings-about-cancel")} disabled={job.busy} onClick={job.finish} />
            <Button
              label={t("settings-about-join-continue")}
              primary
              busy={job.busy}
              disabled={() => !code().trim()}
              onClick={look}
            />
          </>
        }
      >
        <view class="text-sm text-muted">{t("settings-about-join-description")}</view>
        <TextField label={t("settings-about-join-code")} autoFocus value={code} onChange={setCode} onSubmit={look} />
        {job.message}
      </Dialog>
    );
  });
}

const locked = () => management()?.policy.erase.allowed === "no-one";

function confirmErase() {
  openDialog(() => {
    const job = task();
    return (
      <Dialog
        title={t("settings-erase-title")}
        onClose={job.finish}
        actions={
          <>
            <Button label={t("settings-erase-cancel")} disabled={job.busy} onClick={job.finish} />
            <Button
              label={t("settings-erase-confirm")}
              primary
              destructive
              disabled={locked}
              busy={job.busy}
              onClick={() => job.run({ action: "erase" })}
            />
          </>
        }
      >
        <view class="text-sm">{t("settings-erase-explanation")}</view>
        {job.message}
      </Dialog>
    );
  });
}

export function Management() {
  return () => {
    const data = management();
    if (!data || (!data.erasable && (!data.member || data.member.name))) return;
    return (
      <Group>
        {data.member && !data.member.name && jump(t("settings-about-join"), join)}
        {data.erasable && (
          <view class="items-center py-3 gap-3">
            <view class="grow min-w-0 flex-col gap-1">
              <view class="text-[15px] font-medium">{t("settings-erase")}</view>
              <view class="text-sm text-muted">{t("settings-erase-description")}</view>
            </view>
            {locked() && <Icon name="lock" size={16} />}
            <Button label={t("settings-erase-open")} primary destructive disabled={locked} onClick={confirmErase} />
          </view>
        )}
      </Group>
    );
  };
}
