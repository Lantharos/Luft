import { createSignal, type Child } from "@lantharos/adler";
import { Button, colors, Dialog, DialogLayer, Icon, Scroll, t } from "@luft/porcelain";
import { byConcern, readable, suggestedFix } from "../../src/lib/developer/pages/release/details.ts";
import type { CheckResult, Release } from "../../src/lib/developer/store.ts";
import { Heading, Line } from "./dashboard.tsx";

const [dialog, show] = createSignal<(() => Child) | null>(null);
const close = () => show(null);
const icons = { passed: "circle-check", warning: "triangle-alert", failed: "circle-x" };

export function CheckDialog() {
  return <DialogLayer current={dialog} />;
}

export function Checks({ release }: { release: Release }) {
  if (!release.checks.length) return null;
  const flagged = release.checks.filter((check) => check.status !== "passed");
  const passed = release.checks.length - flagged.length;
  const all = () =>
    show(() => () => (
      <Dialog title={t("developer-checks-of", { version: release.version })} size="large" onClose={close}>
        <view class="h-[360px]">
          <Scroll>
            <view class="flex-col">{byConcern(release.checks).map((check) => row(check, all))}</view>
          </Scroll>
        </view>
      </Dialog>
    ));
  function row(check: CheckResult, back?: () => void) {
    const title = t("developer-check-" + check.name);
    const fix = suggestedFix(check, release);
    const details = () =>
      show(() => () => {
        const pairs = readable(check.detail);
        const raw = !pairs && check.detail != null ? JSON.stringify(check.detail, null, 2) : null;
        return (
          <Dialog
            title={title}
            size="medium"
            onClose={close}
            actions={back && <Button label={t("ui-dialog-back")} onClick={back} />}
          >
            <view class="flex-col min-h-0" style={{ maxHeight: 340 }}>
              <Scroll>
                <view class="flex-col gap-3">
                  <view>{check.summary}</view>
                  {fix && <view class="text-sm text-muted">{t(fix)}</view>}
                  {pairs?.map(([key, value]) => (
                    <view class="gap-4">
                      <view class="w-[140px] text-sm text-muted">{key}</view>
                      <view class="grow w-0 text-sm">{value}</view>
                    </view>
                  ))}
                  {raw && <view class="text-sm">{raw}</view>}
                </view>
              </Scroll>
            </view>
          </Dialog>
        );
      });
    return (
      <Line title={title} detail={check.summary} onClick={fix || check.detail != null ? details : undefined}>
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
      <view class="flex-col rounded-2xl bg-raised p-1">
        {flagged.map((check) => row(check))}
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
