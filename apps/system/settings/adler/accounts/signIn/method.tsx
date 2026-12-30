import { createEffect, createSignal, feed, untrack, type Child } from "@lantharos/adler";
import {
  Button,
  ConfirmDialog,
  Dialog,
  Loading,
  openDialog,
  SecurityKeyTile,
  showMessage,
  Spinner,
  t,
} from "@luft/kontur";
import { createTask } from "../../shared/bridge";
import { field } from "../../shared/form";
import type { FoundSecurityKey, FoundSmartCard, SignInChange } from "../../shared/types";

type Method = "key" | "card";
type Found = FoundSecurityKey | FoundSmartCard;

const texts = {
  key: {
    add: "ui-security-key-add-title",
    added: "ui-security-key-added",
    remove: "settings-users-keys-remove-key-title",
    missing: "ui-security-key-plug-in",
    waiting: "ui-security-key-waiting",
    ops: { find: "findKey", add: "addKey", remove: "removeKey" },
    shortest: 4,
  },
  card: {
    add: "settings-users-keys-add-card",
    added: "settings-users-keys-card-added",
    remove: "settings-users-keys-remove-card-title",
    missing: "settings-users-keys-insert-card",
    waiting: "settings-accounts-sign-in",
    ops: { find: "findCard", add: "addCard", remove: "removeCard" },
    shortest: 1,
  },
};

/** Says why a change was turned down, and whether it was. */
export function reportRefusal(result: SignInChange) {
  if (result.outcome !== "refused") return false;
  const reason = result.refusal === "already-enrolled" ? "already-added" : result.refusal;
  showMessage(t("settings-change-failed"), t("ui-sign-in-" + reason));
  return true;
}

export const removeMethod = (method: Method, id: string, name: string) =>
  openDialog((close) => {
    const { busy, start } = createTask();
    const { remove, ops } = texts[method];
    return (
      <ConfirmDialog
        title={t(remove)}
        detail={name}
        action={t("settings-users-remove")}
        busy={busy}
        onClose={close}
        onConfirm={() =>
          start<SignInChange>(ops.remove, id, (result) => {
            if (!reportRefusal(result)) close();
          })
        }
      />
    );
  });

/** How the device in the reader wants to be unlocked. */
function access(device: Found | null) {
  if (!device || !("hasPin" in device) || device.hasPin) return "pin";
  return device.checksFingerprints ? "fingerprint" : "new-pin";
}

const hints = {
  "new-pin": "ui-security-key-choose-pin",
  fingerprint: "ui-security-key-ready",
  pin: "ui-security-key-enter-pin",
};

function Device({ method, state, text }: { method: Method; state: "out" | "touch"; text: Child }) {
  if (method === "key") return <SecurityKeyTile state={() => state}>{text}</SecurityKeyTile>;
  return (
    <view class="items-center gap-3">
      {state === "touch" && <Spinner />}
      <view class="text-body">{text}</view>
    </view>
  );
}

export const addMethod = (method: Method) =>
  openDialog((close) => {
    const { add, added, missing, waiting, ops, shortest } = texts[method];
    const finding = createTask();
    const adding = createTask();
    const [device, setDevice] = createSignal<Found | null>(null);
    const [status, setStatus] = createSignal("");
    const pin = field("ui-sign-in-pin", "", { secret: true });
    const again = field("ui-security-key-pin-confirm", "", {
      secret: true,
      check: () =>
        again.raw().length >= pin.raw().length && again.raw() !== pin.raw() && "ui-security-key-pin-mismatch",
    });
    const touch = feed<{ step: number }>("settings.key.touch");
    let last = untrack(touch);
    createEffect(() => {
      const next = touch();
      if (!next || last === next) return;
      last = next;
      setStatus(t(next.step === 2 ? "ui-security-key-touch-again" : "ui-security-key-touch"));
    });
    const find = () => {
      setDevice(null);
      finding.start<Found>(ops.find, undefined, setDevice);
    };
    find();
    const ready = () => {
      if (!device()?.found) return false;
      const way = access(device());
      return (
        way === "fingerprint" ||
        (pin.raw().length >= shortest && (way === "pin" || pin.raw() === again.raw()))
      );
    };
    const submit = () => {
      if (!ready() || adding.busy()) return;
      setStatus(t(waiting));
      adding.start<SignInChange>(ops.add, pin.raw(), (result) => {
        if (reportRefusal(result)) return;
        close();
        showMessage(t(add), t(added));
      });
      pin.set("");
      again.set("");
    };
    const action = () => {
      if (device()?.found)
        return (
          <Button
            primary
            busy={adding.busy}
            disabled={() => !ready()}
            label={t("ui-sign-in-add")}
            onClick={submit}
          />
        );
      return (
        <Button primary busy={finding.busy} label={t("settings-users-try-again")} onClick={find} />
      );
    };
    return (
      <Dialog title={t(add)} onClose={close} actions={action}>
        {() => {
          const found = device();
          if (!found) return <Loading label={t(add)} />;
          if (!found.found) return <Device method={method} state="out" text={t(missing)} />;
          if (adding.busy()) return <Device method={method} state="touch" text={status} />;
          const way = access(found);
          return (
            <>
              {"name" in found && found.name && <view class="text-label font-medium truncate">{found.name}</view>}
              <view class="text-body text-muted">
                {t(method === "card" ? "settings-users-keys-card-pin" : hints[way])}
              </view>
              {way !== "fingerprint" && pin.render(submit, true)}
              {way === "new-pin" && again.render(submit)}
            </>
          );
        }}
      </Dialog>
    );
  });
