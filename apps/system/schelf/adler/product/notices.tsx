import type { Child } from "@lantharos/adler";
import { Button, colors, Icon, language, t } from "@luft/kontur";
import { combined, type Item } from "../catalog.ts";
import { beingWorkedOn } from "../management/activity.tsx";
import { locked } from "../permissions/policy.tsx";
import { checking } from "../store/actions.ts";
import { updateFor, versions } from "../updates/model.ts";
import { channelTitle, chooseChannel } from "./channel.tsx";
import type { Product } from "./model.ts";

interface NoticeProps {
  icon: string;
  title: string;
  detail?: string;
  action?: Child;
}

function Notice({ icon, title, detail, action }: NoticeProps) {
  return (
    <view class="items-center gap-3.5 pl-4 pr-3 py-3 rounded-group bg-raised" style={{ minHeight: 60 }}>
      <Icon name={icon} size={19} color={colors.muted} />
      <view class="flex-col grow min-w-0 gap-0.5">
        <view class="text-body font-medium">{title}</view>
        {detail && <view class="text-caption text-muted">{detail}</view>}
      </view>
      {action}
    </view>
  );
}

function update(product: Product) {
  const record = product.record();
  const found = record && !product.pulled() ? updateFor(record) : undefined;
  if (!found || beingWorkedOn(found.keys)) return null;
  const { entry, action, label, run } = found;
  return (
    <Notice
      icon="download"
      title={versions(entry) || label}
      action={<Button primary label={label} onClick={run} disabled={() => checking() || locked(action.key)} />}
    />
  );
}

function availability(product: Product, show: (item: Item) => void) {
  const page = product.page();
  if (!page) return [];
  const { replacedBy: next, withdrawn, needsLuft, needsReview, endedChannel, channel } = page;
  const offered = product.channels();
  return [
    next ? (
      <Notice
        icon="arrow-right-left"
        title={t("app-replaced", { name: next.app.name })}
        detail={next.note}
        action={
          <Button
            label={t("app-replaced-open", { name: next.app.name })}
            onClick={() => show(combined([], [next.app])[0]!)}
          />
        }
      />
    ) : (
      withdrawn && <Notice icon="circle-minus" title={t("app-withdrawn")} />
    ),
    needsLuft && (
      <Notice
        icon="monitor-up"
        title={t(page.version ? "app-newest-needs-luft" : "app-needs-luft", { version: needsLuft })}
      />
    ),
    !!needsReview?.length && (
      <Notice
        icon="hourglass"
        title={t("app-needs-review", {
          needs: new Intl.ListFormat(language, { type: "conjunction" }).format(
            needsReview.map((part) => t("extension-access-" + part + ".needs")),
          ),
        })}
      />
    ),
    endedChannel && channel && (
      <Notice
        icon="git-branch"
        title={t("app-channel-ended", { ended: endedChannel, channel: channelTitle(channel) })}
        detail={product.record() && t("app-channel-keep-ended", { channel: channelTitle(channel) })}
      />
    ),
    product.unreleased() && (
      <Notice
        icon="package"
        title={
          offered && channel
            ? t("product-unavailable-channel", { channel: channelTitle(channel) })
            : t("product-unavailable")
        }
        action={
          offered && (
            <Button label={t("product-change-channel")} onClick={() => chooseChannel(product.id, page, false)} />
          )
        }
      />
    ),
  ];
}

function warning(product: Product) {
  const block = product.record()?.block;
  if (!block) return null;
  const name = product.item().name;
  const reason = block.note ?? block.reason;
  return product.pulled() ? (
    <Notice icon="shield-alert" title={t("app-pulled", { name })} detail={t("app-pulled-description", { reason })} />
  ) : (
    <Notice icon="triangle-alert" title={t("app-warning", { name })} detail={reason} />
  );
}

/** What has to be known before anything else, such as an update or a warning. */
export function Notices({ product, show }: { product: Product; show: (item: Item) => void }) {
  return () => {
    const all = [warning(product), update(product), ...availability(product, show)].filter(Boolean);
    return !!all.length && <view class="flex-col gap-2">{all}</view>;
  };
}
