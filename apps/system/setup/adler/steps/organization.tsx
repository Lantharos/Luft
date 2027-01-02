import { Button, formats, Icon, Scroll, showMessage, t, Tiles } from "@lantharos/kontur";
import { describe } from "@luft/organization/managed";
import { Page } from "../frame.tsx";
import { next } from "../state/flow.ts";
import { joining, unusable } from "../state/organization.ts";

const units = [
  ["hour", 3600],
  ["minute", 60],
  ["second", 1],
] as const;

/** How long something lasts, in the largest unit that says it whole. */
function length(seconds: number) {
  const [unit, size] = units.find(([, size]) => seconds % size === 0)!;
  return new Intl.NumberFormat(formats(), { style: "unit", unit, unitDisplay: "long" }).format(seconds / size);
}

const decisions = describe(t as Parameters<typeof describe>[0], length);

const Building = () => (
  <view class="items-center justify-center">
    <Icon name="building-2" size={92} />
  </view>
);

const Decided = ({ lines }: { lines: string[] }) => (
  <Scroll fill>
    <view class="grow flex-col justify-center">
      <Tiles columns={2}>
        {lines.map((line) => (
          <view class="grow items-center rounded-row bg-raised px-4 py-2.5 text-body" style={{ minHeight: 48 }}>
            <view class="grow min-w-0">{line}</view>
          </view>
        ))}
      </Tiles>
    </view>
  </Scroll>
);

/** What joining an organization means, or why its file can’t be used. */
export function Organization() {
  const onwards = <Button primary label={t("setup-continue")} onClick={next} />;
  return () => {
    const found = joining();
    const lines = found ? decisions(found.policy) : [];
    if (found)
      return (
        <Page
          title={t("setup-organization-title", { organization: found.name })}
          detail={t(lines.length ? "setup-organization-decides" : "setup-organization-nothing", { organization: found.name })}
          actions={onwards}
        >
          {lines.length ? <Decided lines={lines} /> : <Building />}
        </Page>
      );
    return (
      <Page
        title={t("setup-organization-unusable-title")}
        detail={t("setup-organization-unusable-description")}
        actions={
          <>
            <Button
              label={t("setup-finishing-details")}
              onClick={() => showMessage(t("setup-finishing-details-title"), unusable())}
            />
            {onwards}
          </>
        }
      >
        <Building />
      </Page>
    );
  };
}
