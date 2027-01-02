import { createEffect, createSignal, onCleanup } from "@lantharos/adler";
import { Button, closeDialogs, Dialog, formats, NavTile, t, Tiles, Problem } from "@lantharos/kontur";
import { describe } from "@luft/organization/managed";
import {
  eraseComputer,
  joinOrganization,
  leaveOrganization,
  lookForSticks,
  management,
  policy,
  readJoinCode,
  stick,
  stopLookingForSticks,
  type Joining,
  type Policy,
} from "../../commands";
import { confirm, createJob, step } from "../../shared/dialogs";
import { field } from "../../shared/form";
import { tint } from "../../shared/tints";

const managed = describe(t as Parameters<typeof describe>[0], (seconds) => {
  const parts = [
    ["day", Math.floor(seconds / 86400)],
    ["hour", Math.floor((seconds % 86400) / 3600)],
    ["minute", Math.floor((seconds % 3600) / 60)],
    ["second", seconds % 60],
  ] as const;
  const units = parts
    .filter(([, n]) => n > 0)
    .map(([unit, n]) => new Intl.NumberFormat(formats(), { style: "unit", unit, unitDisplay: "long" }).format(n));
  return new Intl.ListFormat(formats(), { type: "unit" }).format(units);
});

function decisions(policy: Policy, empty: string) {
  const lines = managed(policy);
  if (!lines.length) return <view class="text-body text-muted">{empty}</view>;
  return (
    <view class="flex-col gap-2.5">
      {lines.map((line) => (
        <view class="text-body">{line}</view>
      ))}
    </view>
  );
}

function showManagement() {
  step(() => {
    const job = createJob(async (organization: string) => {
      const left = await leaveOrganization(
        t("settings-about-leave-choose", { organization }),
        t("settings-about-leave-files"),
      );
      if (left) closeDialogs();
    });
    return () => {
      const rules = policy();
      const { name } = rules.organization;
      const organization = management()!.member?.name;
      return (
        <Dialog
          title={
            name ? t("settings-about-managed-title", { organization: name }) : t("settings-about-managed-title-unnamed")
          }
          size="medium"
          onClose={job.finish}
          actions={
            <>
              {organization && (
                <Button
                  label={t("settings-about-leave", { organization })}
                  busy={job.busy}
                  onClick={() => job.run(organization)}
                />
              )}
              <Button label={t("settings-about-done")} primary disabled={job.busy} onClick={job.finish} />
            </>
          }
        >
          {decisions(rules, t("settings-about-managed-nothing"))}
          {job.problem}
        </Dialog>
      );
    };
  });
}

export function managedTile() {
  const rules = policy();
  const organization = rules.organization.name;
  if (!management() || (!organization && !managed(rules).length)) return null;
  return (
    <NavTile
      icon="building-2"
      plate={tint("system")}
      label={organization ? t("settings-about-managed", { organization }) : t("settings-about-managed-unnamed")}
      onClick={showManagement}
    />
  );
}

function confirmJoin({ name: organization, policy, text }: Joining) {
  step(() => {
    const job = createJob(async () => {
      await joinOrganization(text);
      closeDialogs();
    });
    return (
      <Dialog
        title={t("settings-about-join-title", { organization })}
        size="medium"
        onClose={job.finish}
        actions={
          <>
            <Button label={t("settings-about-cancel")} disabled={job.busy} onClick={job.finish} />
            <Button label={t("settings-about-join-confirm")} primary busy={job.busy} onClick={() => job.run()} />
          </>
        }
      >
        <view class="text-body text-muted">{t("settings-about-join-decides", { organization })}</view>
        {decisions(policy, t("settings-about-join-nothing", { organization }))}
        {job.problem}
      </Dialog>
    );
  });
}

function join() {
  step(() => {
    const code = field(t("settings-about-join-code"));
    const [problem, say] = createSignal("");
    const job = createJob(async () => {
      say("");
      confirmJoin(await readJoinCode(code.get()));
    });
    void lookForSticks();
    onCleanup(() => void stopLookingForSticks());
    createEffect(() => {
      const found = stick();
      if (!found || job.busy()) return;
      if (found.kind === "valid") confirmJoin(found);
      else say(found.problem);
    });
    const look = () => {
      if (code.get() && !job.busy()) job.run();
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
              disabled={() => !code.get()}
              onClick={look}
            />
          </>
        }
      >
        <view class="text-body text-muted">{t("settings-about-join-description")}</view>
        {code.render(look, true)}
        {job.problem}
        <Problem text={problem} />
      </Dialog>
    );
  });
}

const erase = () =>
  confirm({
    title: t("settings-erase-title"),
    detail: t("settings-erase-explanation"),
    confirm: t("settings-erase-confirm"),
    onConfirm: eraseComputer,
  });

export function Management() {
  return () => {
    const data = management();
    if (!data) return null;
    const { member, erasable } = data;
    const joinable = member && !member.name;
    if (!erasable && !joinable) return null;
    const locked = policy().erase.allowed === "no-one";
    return (
      <Tiles fill>
        {joinable && <NavTile icon="building-2" label={t("settings-about-join-open")} onClick={join} />}
        {erasable && (
          <NavTile
            icon="trash"
            label={t("settings-erase")}
            detail={t(locked ? "ui-row-managed" : "settings-erase-description")}
            trailing={<Button label={t("settings-erase-open")} destructive disabled={locked} onClick={erase} />}
          />
        )}
      </Tiles>
    );
  };
}
