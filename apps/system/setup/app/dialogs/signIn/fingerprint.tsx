import { batch, createSignal, onCleanup, untrack } from "@lantharos/adler";
import { Button, colors, Dialog, Icon, openDialog, Ring, t } from "@lantharos/kontur";
import { addFingerprint, stopFingerprint, type Fingerprints } from "../../commands.ts";
import { Hands, nameOf } from "../../drawings/hands.tsx";

type Outcome =
  | "retry"
  | "swipe-too-short"
  | "not-centered"
  | "remove-and-retry"
  | "added"
  | "full"
  | "disconnected";

const results: Record<string, Outcome> = {
  "enroll-retry-scan": "retry",
  "enroll-swipe-too-short": "swipe-too-short",
  "enroll-finger-not-centered": "not-centered",
  "enroll-remove-and-retry": "remove-and-retry",
  "enroll-completed": "added",
  "enroll-data-full": "full",
  "enroll-disconnected": "disconnected",
};

function instruction(swipe: boolean, finger: string, result: string) {
  if (!result) return t(swipe ? "ui-fingerprint-swipe" : "ui-fingerprint-place", { finger: nameOf(finger, true) });
  if (result === "enroll-stage-passed") return t(swipe ? "ui-fingerprint-stage-passed-swipe" : "ui-fingerprint-stage-passed");
  if (result === "enroll-duplicate") return t("setup-fingerprint-duplicate");
  return t(`ui-fingerprint-${results[result] ?? "failed"}`);
}

const refused: string[] = [];

/** Picks a finger, and has the reader learn it. */
export const addFinger = (reader: Fingerprints, done: (finger: string) => void) =>
  openDialog((close) => {
    const [finger, pick] = createSignal("");
    const [result, tell] = createSignal("");
    const [ended, end] = createSignal(false);
    const [problem, say] = createSignal("");
    const [passed, pass] = createSignal(0);
    const added = () => result() === "enroll-completed";

    const scan = (chosen: string) => {
      batch(() => {
        pick(chosen);
        tell("");
        say("");
        end(false);
        pass(0);
      });
      addFingerprint(chosen, ({ result, done: last }) =>
        batch(() => {
          tell(result);
          if (result === "enroll-stage-passed") pass((count) => count + 1);
          if (!last) return;
          end(true);
          if (result === "enroll-duplicate") refused.push(chosen);
          if (result !== "enroll-completed") return;
          reader.enrolled.push(chosen);
          done(chosen);
        }),
      ).catch((error: Error) =>
        batch(() => {
          end(true);
          say(error.message);
        }),
      );
    };
    const stop = () => untrack(() => finger() && !ended() && stopFingerprint());
    onCleanup(() => void stop());

    const other = () => pick("");
    const fraction = () => (added() ? 1 : reader.stages > 0 ? passed() / reader.stages : 0);
    return (
      <Dialog
        title={() => (finger() ? nameOf(finger()) : t("setup-fingerprint-which"))}
        onClose={close}
        actions={() =>
          finger() &&
          ended() && (
            <>
              {result() !== "enroll-data-full" && (
                <Button
                  primary={result() === "enroll-duplicate"}
                  label={t(added() ? "setup-fingerprint-add-another" : "setup-fingerprint-other")}
                  onClick={other}
                />
              )}
              {(added() || result() === "enroll-data-full") && (
                <Button primary label={t("setup-done")} onClick={close} />
              )}
              {!added() && !["enroll-data-full", "enroll-duplicate"].includes(result()) && (
                <Button primary label={t("setup-try-again")} onClick={() => scan(untrack(finger))} />
              )}
            </>
          )
        }
      >
        {() =>
          finger() ? (
            <view class="flex-col items-center justify-center gap-6 rounded-group bg-raised" style={{ height: 250 }}>
              <Ring label={nameOf(finger())} fraction={fraction} size={124}>
                {() => <Icon name={added() ? "check" : "fingerprint"} size={60} />}
              </Ring>
              <view
                class="w-full justify-center text-body font-medium text-center px-5"
                style={() => ({ minHeight: 38, color: ended() && !added() ? colors.danger : colors.text })}
              >
                {() => problem() || instruction(reader.swipe, finger(), result())}
              </view>
            </view>
          ) : (
            <Hands added={reader.enrolled} refused={refused} choose={scan} />
          )
        }
      </Dialog>
    );
  });
