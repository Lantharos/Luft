import { createSignal, onCleanup } from "@lantharos/adler";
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
import {
  addFingerprint,
  computer,
  fingerprints,
  removeFingerprint,
  stopWaiting,
  type Fingerprints,
} from "../../../commands";
import { confirm } from "../../../shared/dialogs";
import { Managed } from "../../../shared/managed";
import { allowedWay } from "./ways";

const fingers = (["index-finger", "thumb", "middle-finger", "ring-finger", "little-finger"] as const).flatMap(
  (finger) => [`right-${finger}` as const, `left-${finger}` as const],
);
type Finger = (typeof fingers)[number];

type Name = Finger extends infer Each ? (Each extends `${infer Name}-finger` ? Name : Each) : never;

function nameOf(finger: string, inline = false) {
  const id = `ui-finger-${finger.replace(/-finger$/, "") as Name}` as const;
  return t(inline ? `${id}.inline` : id);
}

const results = {
  "enroll-retry-scan": "retry",
  "enroll-swipe-too-short": "swipe-too-short",
  "enroll-finger-not-centered": "not-centered",
  "enroll-remove-and-retry": "remove-and-retry",
  "enroll-completed": "added",
  "enroll-data-full": "full",
  "enroll-disconnected": "disconnected",
  "enroll-duplicate": "duplicate",
} as const;

function instruction({ swipe }: Fingerprints, finger: string, result: string) {
  if (!result) return t(swipe ? "ui-fingerprint-swipe" : "ui-fingerprint-place", { finger: nameOf(finger, true) });
  if (result === "enroll-stage-passed")
    return t(swipe ? "ui-fingerprint-stage-passed-swipe" : "ui-fingerprint-stage-passed");
  return t(`ui-fingerprint-${result in results ? results[result as keyof typeof results] : "failed"}`);
}

const waiting = { result: "", done: false };

const enroll = (reader: Fingerprints, finger: string, free: Finger[]) =>
  openDialog((close) => {
    const [phase, setPhase] = createSignal(waiting);
    const [error, setError] = createSignal("");
    const [passed, setPassed] = createSignal(0);
    onCleanup(() => void stopWaiting());
    const start = () => {
      setPhase(waiting);
      setPassed(0);
      setError("");
      addFingerprint(finger, (progress) => {
        setPhase(progress);
        if (progress.result === "enroll-stage-passed") setPassed((count) => count + 1);
      }).catch((error: Error) => setError(error.message));
    };
    start();
    const another = () => {
      close();
      chooseFinger(reader, free);
    };
    const actions = () => {
      const { result, done } = phase();
      if (result === "enroll-completed") return <Button primary label={t("settings-users-done")} onClick={close} />;
      if (!done && !error()) return <Button label={t("settings-users-cancel")} onClick={close} />;
      return (
        <>
          <Button label={t("settings-users-close")} onClick={close} />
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
      <Dialog title={nameOf(finger)} onClose={close} actions={actions}>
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

const chooseFinger = (reader: Fingerprints, free: Finger[]) =>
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
    onConfirm: () => removeFingerprint(finger),
  });

export function Prints() {
  const { preview } = computer();
  return () => {
    const reader = fingerprints();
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
