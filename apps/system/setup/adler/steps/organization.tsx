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
  return new Intl.NumberFormat(formats, { style: "unit", unit, unitDisplay: "long" }).format(seconds / size);
}

const decisions = describe(t, length);

function Decided({ name, lines }: { name: string; lines: string[] }) {
  if (!lines.length)
    return (
      <view class="flex-col items-center gap-5">
        <Icon name="building-2" size={92} />
        <view class="text-label text-muted">{t("setup-organization-nothing", { organization: name })}</view>
      </view>
    );
  return (
    <Tiles columns={2}>
      {lines.map((line) => (
        <view class="grow items-center rounded-row bg-raised px-4 py-2.5 text-body" style={{ minHeight: 48 }}>
          <view class="grow min-w-0">{line}</view>
        </view>
      ))}
    </Tiles>
  );
}

/** What joining an organization means, or why its file can’t be used. */
export function Organization() {
  const onwards = <Button primary label={t("setup-continue")} onClick={next} />;
  return () => {
    const found = joining();
    if (found)
      return (
        <Page
          title={t("setup-organization-title", { organization: found.name })}
          detail={t("setup-organization-decides", { organization: found.name })}
          actions={onwards}
        >
          <Scroll>
            <Decided name={found.name} lines={decisions(found.policy)} />
          </Scroll>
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
        <view class="items-center justify-center">
          <Icon name="building-2" size={92} />
        </view>
      </Page>
    );
  };
}
