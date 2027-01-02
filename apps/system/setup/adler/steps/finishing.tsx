import { createMemo, type Child } from "@lantharos/adler";
import { Button, colors, percent, t, Tiles } from "@lantharos/kontur";
import { BlueScreen } from "../drawings/blueScreen.tsx";
import { Mark } from "../drawings/mark.tsx";
import { Page } from "../frame.tsx";
import { code, progress } from "../state/sample.ts";

function Copying() {
  return (
    <Page title={t("setup-finishing-installing-title")} note={t("setup-early-report-short")}>
      <view class="flex-col items-center gap-7">
        <Mark height={196} fraction={progress} />
        <view class="font-semibold tabular-nums" style={{ fontSize: 24, lineHeight: 1.25 }}>
          {() => percent(progress())}
        </view>
      </view>
    </Page>
  );
}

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

function Installed() {
  return (
    <Page
      title={t("setup-finishing-installed-title")}
      detail={t("setup-enroll-photo")}
      actions={<Button primary label={t("setup-restart-now")} onClick={() => {}} />}
    >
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
        <view
          class="flex-col items-center justify-center rounded-row"
          style={{ height: 112, background: colors.accent, color: colors.accentText }}
        >
          <view
            class="font-semibold tabular-nums"
            style={{ family: "mono", fontSize: 32, lineHeight: 1.25, }}
            accessibility={{ role: "label", label: code }}
          >
            {code.slice(0, 4)}
            <view style={{ width: 14 }} />
            {code.slice(4)}
          </view>
        </view>
      </Tiles>
    </Page>
  );
}

/** Installing, and what’s left to do once it’s done. */
export function Finishing() {
  const done = createMemo(() => progress() === 1);
  return () => (done() ? <Installed /> : <Copying />);
}
