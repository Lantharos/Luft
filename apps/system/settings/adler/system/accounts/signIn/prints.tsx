import { createEffect, createSignal, untrack } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
import {
  Button,
  colors,
  Dialog,
  Icon,
  IconButton,
  Meter,
  NavTile,
  openDialog,
  PickerDialog,
  Section,
  t,
  Tiles,
} from "@lantharos/kontur";
import { run } from "../../../shared/bridge";
import { confirm } from "../../../shared/dialogs";
import { Managed } from "../../../shared/managed";
import { computer } from "../../../shared/system";
import type { EnrollProgress, Fingerprints } from "../types";
import { allowedWay } from "./ways";

const fingers = ["index-finger", "thumb", "middle-finger", "ring-finger", "little-finger"].flatMap((finger) => [
  "right-" + finger,
  "left-" + finger,
]);

const nameOf = (finger: string, inline = false) =>
  t("ui-finger-" + finger.replace(/-finger$/, "") + (inline ? ".inline" : ""));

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

function instruction({ swipe }: Fingerprints, finger: string, result: string) {
  if (!result) return t(swipe ? "ui-fingerprint-swipe" : "ui-fingerprint-place", { finger: nameOf(finger, true) });
  if (result === "enroll-stage-passed") return t("ui-fingerprint-stage-passed" + (swipe ? "-swipe" : ""));
  return t("ui-fingerprint-" + (results[result] ?? "failed"));
}

const waiting: EnrollProgress = { result: "", done: false };

const enroll = (reader: Fingerprints, finger: string, free: string[]) =>
  openDialog((close) => {
    const event = feed<EnrollProgress>("settings.print.progress");
    let last = untrack(event);
    const [phase, setPhase] = createSignal(waiting);
    const [error, setError] = createSignal("");
    const [passed, setPassed] = createSignal(0);
    createEffect(() => {
      const next = event();
      if (!next || next === last) return;
      last = next;
      setPhase(next);
      if (next.result === "enroll-stage-passed") setPassed((count) => count + 1);
    });
    const stop = () => {
      run("stop");
      close();
    };
    const start = () => {
      setPhase(waiting);
      setPassed(0);
      setError("");
      run("enroll", finger, undefined, undefined, setError);
    };
    start();
    const another = () => {
      stop();
      chooseFinger(reader, free);
    };
    const actions = () => {
      const { result, done } = phase();
      if (result === "enroll-completed") return <Button primary label={t("settings-users-done")} onClick={stop} />;
      if (!done && !error()) return <Button label={t("settings-users-cancel")} onClick={stop} />;
      return (
        <>
          <Button label={t("settings-users-close")} onClick={stop} />
          {result === "enroll-duplicate" && free.length > 0 && (
            <Button primary label={t("settings-users-fingerprint-another")} onClick={another} />
          )}
          {result !== "enroll-duplicate" && result !== "enroll-data-full" && (
            <Button primary label={t("settings-users-try-again")} onClick={start} />
          )}
        </>
      );
    };
    const fraction = () => (phase().result === "enroll-completed" ? 1 : passed() / reader.stages);
    return (
      <Dialog title={nameOf(finger)} onClose={stop} actions={actions}>
        <view class="flex-col items-center gap-4 py-3">
          <Icon name="fingerprint" color={colors.accent} size={52} />
          <view class="w-full justify-center text-body text-center">
            {() => error() || instruction(reader, finger, phase().result)}
          </view>
          {reader.stages > 0 && (
            <view class="w-[240px]">
              <Meter label={nameOf(finger)} fraction={fraction} />
            </view>
          )}
        </view>
      </Dialog>
    );
  });

const chooseFinger = (reader: Fingerprints, free: string[]) =>
  openDialog((close) => (
    <PickerDialog
      title={t("settings-users-fingerprint-add")}
      value={() => null}
      options={free.map((finger) => [finger, nameOf(finger)] as const)}
      onChange={(finger) =>
        enroll(
          reader,
          finger,
          free.filter((other) => other !== finger),
        )
      }
      onClose={close}
    />
  ));

const remove = (finger: string) =>
  confirm({
    title: t("settings-users-fingerprint-remove-title"),
    detail: t("settings-users-fingerprint-remove-description", { finger: nameOf(finger, true) }),
    confirm: t("settings-users-remove"),
    op: "delete",
    data: finger,
  });

export function Prints() {
  const data = feed<Fingerprints | null>("settings.prints");
  const { preview } = computer();
  return () => {
    const reader = data();
    if (!reader) return null;
    const free = fingers.filter((finger) => !reader.enrolled.includes(finger));
    const canAdd = !preview && free.length > 0;
    if (!canAdd && !reader.enrolled.length) return null;
    return (
      <Section
        title={t("settings-users-fingerprints")}
        action={
          canAdd &&
          (allowedWay("fingerprint") ? (
            <Button
              icon="plus"
              label={t("settings-users-fingerprint-add-open")}
              onClick={() => chooseFinger(reader, free)}
            />
          ) : (
            <Managed />
          ))
        }
      >
        <Tiles columns={3} narrowest={200}>
          {reader.enrolled.map((finger) => (
            <NavTile
              icon="fingerprint"
              label={nameOf(finger)}
              trailing={
                !preview && (
                  <IconButton
                    icon="trash"
                    label={t("settings-users-fingerprint-remove", { finger: nameOf(finger, true) })}
                    onClick={() => remove(finger)}
                  />
                )
              }
            />
          ))}
        </Tiles>
      </Section>
    );
  };
}
