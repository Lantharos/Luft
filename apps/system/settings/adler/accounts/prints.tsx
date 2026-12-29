import { createSignal, createEffect, feed, untrack } from "@lantharos/adler";
import { Button, Dialog, Icon, IconButton, t, colors } from "@luft/porcelain";
import type { Fingerprints, EnrollProgress } from "../../src/lib/bindings";
import { Group, heading, row } from "../controls";
import { computer, jump, navigation, setDialog } from "../sections/shared";
import { run, confirm, scroll, close } from "../connections/common";
import { allowed } from "./keys";

const fingers = ["index-finger", "thumb", "middle-finger", "ring-finger", "little-finger"].flatMap((f) => [
  "right-" + f,
  "left-" + f,
]);
const label = (finger: string, inline = false) => t("ui-finger-" + finger.replace(/-finger$/, "") + (inline ? ".inline" : ""));
const results: Record<string, string> = {
  "enroll-retry-scan": "retry",
  "enroll-swipe-too-short": "swipe-too-short",
  "enroll-finger-not-centered": "not-centered",
  "enroll-remove-and-retry": "remove-and-retry",
  "enroll-completed": "added",
  "enroll-data-full": "full",
  "enroll-disconnected": "disconnected",
  "enroll-duplicate": "duplicate",
};
function enroll(reader: Fingerprints, finger: string) {
  setDialog(() => () => {
    const event = feed<EnrollProgress>("settings.print.progress");
    let last = untrack(event);
    const [phase, setPhase] = createSignal<EnrollProgress>({ result: "", done: false });
    const [passed, setPassed] = createSignal(0);
    createEffect(() => {
      const next = event();
      if (!next || next === last) return;
      last = next;
      setPhase(next);
      if (next.result === "enroll-stage-passed") setPassed((n) => n + 1);
    });
    const stop = () => {
      run("stop");
      close();
    };
    run("enroll", finger);
    return (
      <Dialog
        title={label(finger)}
        onClose={stop}
        actions={() => <Button label={t("settings-users-" + (phase().done ? "done" : "cancel"))} onClick={stop} />}
      >
        <view class="flex-col items-center gap-4 py-3">
          <Icon name="fingerprint" color={colors.accent} size={52} />
          {() => {
            const { result } = phase();
            if (!result)
              return (
                <view>
                  {t(reader.swipe ? "ui-fingerprint-swipe" : "ui-fingerprint-place", { finger: label(finger, true) })}
                </view>
              );
            const status =
              result === "enroll-stage-passed"
                ? reader.swipe
                  ? "stage-passed-swipe"
                  : "stage-passed"
                : (results[result] ?? "failed");
            return <view>{t("ui-fingerprint-" + status)}</view>;
          }}
          {reader.stages > 0 && (
            <view class="w-[240px] h-2 rounded-full bg-recess">
              <view
                class="rounded-full"
                style={() => ({
                  width: 240 * (phase().result === "enroll-completed" ? 1 : Math.min(passed() / reader.stages, 1)),
                  background: colors.accent,
                })}
              />
            </view>
          )}
        </view>
      </Dialog>
    );
  });
}
export function Prints() {
  const data = feed<Fingerprints | null>("settings.prints");
  return () => {
    const reader = data();
    if (!reader) return;
    const free = fingers.filter((f) => !reader.enrolled.includes(f));
    const canAdd = !computer().preview && allowed("fingerprint") && free.length > 0;
    if (!canAdd && !reader.enrolled.length) return;
    const choose = () =>
      setDialog(() => () => (
        <Dialog title={t("settings-users-fingerprint-choose")} onClose={close}>
          {scroll(free.map((f) => navigation(label(f), "fingerprint", () => enroll(reader, f))))}
        </Dialog>
      ));
    return (
      <>
        {heading("settings-users-fingerprints")}
        <Group>
          {reader.enrolled.map((f) =>
            row(
              label(f),
              !computer().preview && (
                <IconButton
                  icon="trash"
                  label={t("settings-users-fingerprint-remove", { finger: label(f, true) })}
                  onClick={() =>
                    confirm(
                      t("settings-users-fingerprint-remove-title"),
                      t("settings-users-fingerprint-remove-description", { finger: label(f, true) }),
                      t("settings-users-remove"),
                      "delete",
                      f,
                    )
                  }
                />
              ),
            ),
          )}
          {canAdd && jump(t("settings-users-fingerprint-add-open"), choose)}
        </Group>
      </>
    );
  };
}
