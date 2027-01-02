import { createTask } from "@lantharos/adler";
import type { Child } from "@lantharos/adler";
import { Button, colors, t, Tiles } from "@lantharos/kontur";
import { restart } from "../commands.ts";
import { BlueScreen } from "../drawings/blueScreen.tsx";
import { Page } from "../frame.tsx";
import { report } from "../state/report.ts";

function Captioned({ at, label, children }: { at: number; label: string; children: Child }) {
  return (
    <view class="flex-col gap-1.5 pb-2">
      {children}
      <view class="items-start gap-1.5 px-1 text-body">
        <view class="font-semibold tabular-nums">{`${at}`}</view>
        <view class="grow w-0 min-w-0 text-muted">{label}</view>
      </view>
    </view>
  );
}

function Code({ code }: { code: string }) {
  return (
    <view
      class="flex-col items-center justify-center rounded-row"
      style={{ height: 112, background: colors.accent, color: colors.accentText }}
    >
      <view
        class="font-semibold tabular-nums"
        style={{ family: "mono", fontSize: 32, lineHeight: 1.25 }}
        accessibility={{ role: "label", label: t("setup-enroll-code-label", { code }) }}
      >
        {code.slice(0, 4)}
        <view style={{ width: 14 }} />
        {code.slice(4)}
      </view>
    </view>
  );
}

/** Restarts the computer, and says why when it can’t. */
export function RestartButton({ first = () => Promise.resolve() }: { first?: () => Promise<unknown> }) {
  const restarting = createTask(() => first().then(restart).catch(report(t("setup-restart-failed"))));
  return <Button primary label={t("setup-restart-now")} busy={restarting.busy} onClick={() => void restarting.run()} />;
}

interface BlueScreensProps {
  title: string;
  code: string;
  note?: string;
  actions: Child;
}

/** What the firmware asks after the restart, screen by screen, and the code it wants. */
export function BlueScreens({ title, code, note, actions }: BlueScreensProps) {
  return (
    <Page title={title} detail={t("setup-enroll-photo")} note={note} actions={actions}>
      <Tiles columns={3} narrowest={180}>
        <Captioned at={1} label={t("setup-enroll-any-key")}>
          <BlueScreen heading="Shim UEFI key management" prompt="Press any key" />
        </Captioned>
        <Captioned at={2} label={t("setup-enroll-pick", { option: "Enroll MOK" })}>
          <BlueScreen
            heading="Perform MOK management"
            items={["Continue boot", "Enroll MOK", "Enroll key from disk"]}
            choose="Enroll MOK"
          />
        </Captioned>
        <Captioned at={3} label={t("setup-enroll-pick", { option: "Continue" })}>
          <BlueScreen heading="[Enroll MOK]" items={["View key 0", "Continue"]} choose="Continue" />
        </Captioned>
        <Captioned at={4} label={t("setup-enroll-pick", { option: "Yes" })}>
          <BlueScreen heading="Enroll the key(s)?" items={["No", "Yes"]} choose="Yes" />
        </Captioned>
        <Captioned at={5} label={t("setup-enroll-code")}>
          <BlueScreen heading="Enroll the key(s)?" prompt="Password:" />
        </Captioned>
        <Code code={code} />
      </Tiles>
    </Page>
  );
}
