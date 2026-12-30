import { copyText, createSignal, type Accessor } from "@lantharos/adler";
import { Button } from "../controls/button.tsx";
import { t } from "../theme/locale.ts";

export type Keeping = "save" | "print";
const done = { save: "saved", print: "printing" };

interface KeepKeyProps {
  secret: string;
  /** What’s being done with it now. */
  running: Accessor<Keeping | null>;
  /** What was done with it last. */
  kept: Accessor<Keeping | null>;
  onKeep: (how: Keeping) => void;
  copyable?: boolean;
}

/** The ways to keep a recovery key somewhere else. */
export function KeepKey({ secret, running, kept, onKeep, copyable = true }: KeepKeyProps) {
  const [copied, copy] = createSignal(false);
  return (
    <view class="gap-2 flex-wrap">
      {(["save", "print"] as const).map((how) => () => (
        <Button
          label={t("ui-recovery-key-" + (kept() === how ? done[how] : how))}
          disabled={() => !!running() && running() !== how}
          busy={() => running() === how}
          onClick={() => onKeep(how)}
        />
      ))}
      {copyable &&
        (() => (
          <Button
            disabled={() => !!running()}
            label={t(copied() ? "ui-recovery-key-copied" : "ui-recovery-key-copy")}
            onClick={() => {
              copyText(secret);
              copy(true);
            }}
          />
        ))}
    </view>
  );
}
