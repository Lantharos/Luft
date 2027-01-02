import type { Accessor } from "@lantharos/adler";
import { Button, t } from "@lantharos/kontur";

interface RestartProps {
  name: string;
  busy: Accessor<boolean>;
  restart: () => void;
}

/** Offers to reopen an app that only notices a change when it starts. */
export function Restart({ name, busy, restart }: RestartProps) {
  return (
    <view class="justify-end">
      <Button primary label={t("app-restart-named", { name })} busy={busy} onClick={restart} />
    </view>
  );
}
