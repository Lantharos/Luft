import { createResource, createSignal, createTask, onCleanup, type Child } from "@lantharos/adler";
import { Button, Dialog, openDialog, SecurityKeyTile, showMessage, Spinner, t } from "@lantharos/kontur";
import {
  addSecurityKey,
  addSmartCard,
  findSecurityKey,
  findSmartCard,
  removeSecurityKey,
  removeSmartCard,
  stopWaiting,
  type FoundSecurityKey,
  type FoundSmartCard,
  type SignInChange,
} from "../../../commands";
import { confirm } from "../../../shared/dialogs";
import { field } from "../../../shared/form";

type Method = "key" | "card";
type Found = FoundSecurityKey | FoundSmartCard;

const methods = {
  key: {
    add: "ui-security-key-add-title",
    added: "ui-security-key-added",
    remove: "settings-users-keys-remove-key-title",
    missing: "ui-security-key-plug-in",
    waiting: "ui-security-key-waiting",
    find: findSecurityKey,
    enroll: addSecurityKey,
    take: removeSecurityKey,
    shortest: 4,
  },
  card: {
    add: "settings-users-keys-add-card",
    added: "settings-users-keys-card-added",
    remove: "settings-users-keys-remove-card-title",
    missing: "settings-users-keys-insert-card",
    waiting: "settings-accounts-sign-in",
    find: findSmartCard,
    enroll: addSmartCard,
    take: removeSmartCard,
    shortest: 1,
  },
} as const;

/** Why a change was turned down, unless it went through. */
function refusalOf(change: SignInChange) {
  if (change.outcome !== "refused") return undefined;
  return t(`ui-sign-in-${change.refusal === "already-enrolled" ? "already-added" : change.refusal}`);
}

/** Says why a change was turned down, if it was. */
export function reportRefusal(change: SignInChange) {
  const reason = refusalOf(change);
  if (reason) showMessage(t("settings-change-failed"), reason);
}

export const removeMethod = (method: Method, id: string, name: string) =>
  confirm({
    title: t(methods[method].remove),
    detail: name,
    confirm: t("settings-users-remove"),
    onConfirm: async () => {
      const reason = refusalOf(await methods[method].take(id));
      if (reason) throw new Error(reason);
    },
  });

/** How the device in the reader wants to be unlocked. */
function access(device: Found) {
  if (!("hasPin" in device) || device.hasPin) return "pin";
  return device.checksFingerprints ? "fingerprint" : "new-pin";
}

const hints = {
  "new-pin": "ui-security-key-choose-pin",
  fingerprint: "ui-security-key-ready",
  pin: "ui-security-key-enter-pin",
} as const;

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
    const { add, added, missing, waiting, find, enroll, shortest } = methods[method];
    const device = createResource<true, Found | null>(
      () => true,
      () =>
        find().catch((error: Error) => {
          close();
          showMessage(t("settings-change-failed"), error.message);
          return null;
        }),
    );
    const [status, setStatus] = createSignal("");
    const pin = field(t("ui-sign-in-pin"), "", { secret: true });
    const again = field(t("ui-security-key-pin-confirm"), "", {
      secret: true,
      check: () =>
        again.raw().length >= pin.raw().length && again.raw() !== pin.raw() && t("ui-security-key-pin-mismatch"),
    });
    const touch = (step: number) => setStatus(t(step === 2 ? "ui-security-key-touch-again" : "ui-security-key-touch"));
    onCleanup(() => void stopWaiting());
    const adding = createTask(async (pin: string) => {
      const change = await enroll(pin, touch);
      if (change.outcome === "refused") {
        reportRefusal(change);
        if (change.refusal === `no-${method}`) device.reload();
        return;
      }
      close();
      showMessage(t(add), t(added));
    });
    const ready = () => {
      const found = device();
      if (!found) return false;
      const way = access(found);
      return way === "fingerprint" || (pin.raw().length >= shortest && (way === "pin" || pin.raw() === again.raw()));
    };
    const submit = () => {
      if (!ready() || adding.busy()) return;
      setStatus(t(waiting));
      void adding.run(pin.raw());
      pin.set("");
      again.set("");
    };
    return (
      <Dialog
        title={t(add)}
        onClose={close}
        actions={
          <Button primary busy={adding.busy} disabled={() => !ready()} label={t("ui-sign-in-add")} onClick={submit} />
        }
      >
        {() => {
          const found = device();
          if (!found || device.loading()) return <Device method={method} state="out" text={t(missing)} />;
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
