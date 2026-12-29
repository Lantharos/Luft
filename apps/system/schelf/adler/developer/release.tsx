import { open } from "@lantharos/adler";
import { Button, t } from "@luft/porcelain";
import type { Release } from "../../src/lib/developer/store.ts";
import { size } from "../store/data.ts";
import { Checks } from "./checks.tsx";
import { change } from "./change.tsx";
import { Line, Heading, type DashboardPage } from "./dashboard.tsx";

export function ReleasePage({ page, release }: { page: DashboardPage; release: Release }) {
  const id = page.id!;
  const item = release.id;
  const { version, channel, status } = release;
  const paused = release.rollout_paused;
  const action = t(paused ? "developer-rollout-resume" : "developer-rollout-pause");
  const shipped = status === "live" || status === "rolling-out";
  return (
    <>
      <Line title={t("developer-status-" + status) + " · " + channel} detail={release.next ?? undefined}>
        {release.run_url?.startsWith("https://") && (
          <Button label={t("developer-release-see-build")} onClick={() => open(release.run_url!)} />
        )}
      </Line>
      {release.timeline.map(
        (event) =>
          event.kind === "review" && (
            <Line
              title={
                event.decision ? t("developer-release-reviewed", { decision: event.decision }) : t("developer-release-waiting")
              }
              detail={event.reason ?? undefined}
            />
          ),
      )}
      {release.shell?.requestable && (
        <Line title={t("developer-release-inside-luft")}>
          <Button
            label={t("developer-release-ask")}
            onClick={() =>
              change({
                title: t("developer-release-inside-luft-approval", { version }),
                label: t("developer-release-ask"),
                submit: () => ({ view: "ask", action: { type: "release.inside-luft", app: id, release: item } }),
              })
            }
          />
        </Line>
      )}
      {page.latest && status === "rolling-out" && (
        <>
          <Heading title={t("developer-rollout-reaches", { version, percent: release.rollout_percent + "%" })} />
          <view class="gap-2 flex-wrap">
            <Button
              label={action}
              onClick={() =>
                change({
                  title: t("store-rollout-confirm", { action, version }),
                  label: action,
                  submit: () => ({ view: "rollout", id, item, change: { action: paused ? "resume" : "pause" } }),
                })
              }
            />
            <Button
              label={t("developer-rollout-set")}
              onClick={() =>
                change({
                  title: t("developer-rollout-dialog-title"),
                  detail: t("developer-rollout-dialog-description"),
                  field: t("developer-rollout-percentage"),
                  valid: (value) => /^[1-9][0-9]?$/.test(value),
                  label: t("ui-dialog-done"),
                  submit: (value) => ({ view: "rollout", id, item, change: { action: "set", percent: Number(value) } }),
                })
              }
            />
            <Button
              label={t("developer-rollout-everyone-button")}
              onClick={() =>
                change({
                  title: t("developer-rollout-everyone-title", { version }),
                  detail: t("developer-rollout-everyone-description"),
                  label: t("developer-rollout-everyone-button"),
                  submit: () => ({ view: "rollout", id, item, change: { action: "all" } }),
                })
              }
            />
          </view>
        </>
      )}
      {page.previous && (
        <Line title={t("developer-rollout-roll-back-to", { version: page.previous })}>
          <Button
            label={t("developer-rollout-roll-back")}
            onClick={() =>
              change({
                title: t("developer-rollout-roll-back-to", { version: page.previous! }),
                detail: t("developer-rollout-stops", { version }),
                label: t("developer-rollout-roll-back"),
                submit: () => ({ view: "ask", action: { type: "release.rollback", app: id, release: item } }),
              })
            }
          />
        </Line>
      )}
      {shipped && (
        <view class="gap-2 flex-wrap">
          {page.channels
            ?.filter((other) => other !== channel)
            .map((channel) => {
              const label = t("store-promote", { channel });
              return (
                <Button
                  label={label}
                  onClick={() =>
                    change({
                      title: t("store-rollout-confirm", { action: label, version }),
                      label,
                      submit: () => ({ view: "promote", id, item, channel }),
                    })
                  }
                />
              );
            })}
        </view>
      )}
      {release.notes && <Line title={t("developer-release-notes")} detail={release.notes} />}
      <Checks release={release} />
      <Heading title={t("developer-release-files")} />
      {release.artifacts.map((file) => (
        <Line title={file.name} detail={t("developer-release-file", { platform: file.platform, size: size(file.size) })} />
      ))}
    </>
  );
}
