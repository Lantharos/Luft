import { createSignal } from "@lantharos/adler";
import { t, TextField } from "@lantharos/kontur";

const alike = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Asks for the name of a drive that’s built in, so that nobody erases the wrong one. */
export function createTypedName(name: string | undefined, submit: () => void) {
  const [text, write] = createSignal("");
  if (name === undefined) return { matches: () => true, field: null };
  return {
    matches: () => alike(text(), name),
    field: (
      <view class="flex-col gap-3">
        <view class="text-body">{t("disks-typed-name", { name })}</view>
        <TextField
          label={t("disks-typed-name-label")}
          placeholder={name}
          value={text}
          onChange={write}
          onSubmit={submit}
        />
      </view>
    ),
  };
}
