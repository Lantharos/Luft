import { tw } from "@lantharos/adler";
import { colors, Dialog, Icon, openDialog, Selectable, t } from "@lantharos/kontur";
import type { Check, Release } from "../../commands.ts";
import { byConcern, suggestedFix } from "../findings.ts";
import { Heading, Line } from "../dashboard.tsx";

const icons = { passed: "circle-check", warning: "triangle-alert", failed: "circle-x" } as const;

export function Checks({ release }: { release: Release }) {
  if (!release.checks.length) return null;
  const flagged = release.checks.filter((check) => check.status !== "passed");
  const passed = release.checks.length - flagged.length;
  const all = () =>
    openDialog((close) => (
      <Dialog title={t("developer-checks-of", { version: release.version })} size="large" onClose={close}>
        <view class="flex-col">{byConcern(release.checks).map(row)}</view>
      </Dialog>
    ));
  function row(check: Check) {
    const title = t(`developer-check-${check.name}`);
    const fix = suggestedFix(check, release);
    const details = () =>
      openDialog((close) => (
          <Dialog title={title} size="medium" onClose={close}>
            <Selectable style={tw("gap-3")}>
              <view>{check.summary}</view>
              {fix && <view class="text-body text-muted">{t(fix)}</view>}
              {check.facts.map(([key, value]) => (
                <view class="gap-4">
                  <view class="w-[140px] text-body text-muted">{key}</view>
                  <view class="grow w-0 text-body">{value}</view>
                </view>
              ))}
              {check.raw && <view class="text-body font-mono">{check.raw}</view>}
            </Selectable>
          </Dialog>
      ));
    return (
      <Line title={title} detail={check.summary} onClick={fix || check.facts.length || check.raw ? details : undefined}>
        <Icon name={icons[check.status]} size={18} color={colors.muted} />
      </Line>
    );
  }
  return (
    <>
      <Heading
        title={t(
          release.status === "in-review" && flagged.length ? "developer-release-why-review" : "developer-checks-title",
        )}
      />
      <view class="flex-col rounded-group bg-raised p-1">
        {flagged.map(row)}
        {passed > 0 && (
          <Line
            title={t(flagged.length ? "developer-checks-more-passed" : "developer-checks-all-passed", {
              count: passed,
            })}
            onClick={all}
          >
            <Icon name={icons.passed} size={18} color={colors.muted} />
          </Line>
        )}
      </view>
    </>
  );
}
