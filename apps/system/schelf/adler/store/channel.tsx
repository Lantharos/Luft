import { createEffect, createSignal, post, untrack } from "@lantharos/adler";
import { Button, Dialog, Icon, t } from "@luft/kontur";
import { check } from "./actions.tsx";
import { details, preview, type Product } from "./data.ts";

interface Choice {
  id: string;
  page: Product;
  installed: boolean;
}
const [choice, choose] = createSignal<Choice | null>(null);

function channelTitle(channel: string) {
  return channel === "system" ? t("app-channel-with-luft") : channel.charAt(0).toUpperCase() + channel.slice(1);
}
export function Channels({ id, page, installed, unavailable = false }: Choice & { unavailable?: boolean }) {
  const label =
    unavailable && page.channel
      ? t("product-unavailable-channel", { channel: channelTitle(page.channel) })
      : t("app-channel");
  const action = unavailable ? t("product-change-channel") : channelTitle(page.choice!);
  return (
    <view
      class="items-center gap-3 rounded-row px-3 h-11 hover:bg-hover"
      accessibility={{ role: "button", label: label + " " + action }}
      onClick={() => choose({ id, page, installed })}
    >
      <view class="grow min-w-0">{label}</view>
      <view class="text-muted text-body">{action}</view>
      <Icon name="go-next" size={16} />
    </view>
  );
}

export function ChannelDialog() {
  const current = choice();
  if (!current) return null;
  const { id, page, installed } = current;
  const [selected, select] = createSignal(page.choice!);
  const [pending, setPending] = createSignal(false);
  const initial = untrack(details);
  createEffect(() => {
    const result = details();
    if (result === initial || result?.id !== id) return;
    if (untrack(pending) && installed && result.data) check();
    choose(null);
  });
  const close = () => {
    if (!pending()) choose(null);
  };
  return (
    <Dialog
      title={t("app-channel")}
      onClose={close}
      actions={
        <>
          <Button label={t("ui-dialog-cancel")} onClick={close} />
          <Button
            primary
            label={t("store-follow")}
            busy={pending}
            disabled={() => !!preview() || selected() === page.choice}
            onClick={() => {
              setPending(true);
              post("schelf.channel", { id, channel: selected() });
            }}
          />
        </>
      }
    >
      <view class="flex-col gap-1">
        {page.choices!.map((channel) => (
          <view
            class="h-10 gap-2 rounded-small px-3 items-center hover:bg-hover"
            accessibility={() => ({ role: "button", label: channelTitle(channel), checked: selected() === channel })}
            onClick={() => {
              if (!pending()) select(channel);
            }}
          >
            <view class="grow">{channelTitle(channel)}</view>
            {() => selected() === channel && <Icon name="object-select" size={16} />}
          </view>
        ))}
        {() => {
          const channel = selected();
          const hints: string[] = [];
          if (page.invited?.includes(channel)) {
            hints.push(
              page.developer
                ? t("app-channel-invited", { developer: page.developer })
                : t("app-channel-invited-anyone"),
            );
          } else if (channel === "nightly" || channel === "beta") {
            hints.push(t("app-channel-" + channel));
          } else if (channel === "system" && channel === page.choice && page.channel && !page.endedChannel) {
            hints.push(t("app-channel-luft", { channel: channelTitle(page.channel) }));
          }
          if (channel === page.choice && page.releaseChannel && page.releaseChannel !== page.channel)
            hints.push(t("app-channel-newest", { channel: channelTitle(page.releaseChannel) }));
          if (installed && channel === "stable" && page.channel !== "stable") hints.push(t("app-channel-keep-stable"));
          return hints.length > 0 && <view class="text-muted text-body px-3">{hints.join(" ")}</view>;
        }}
      </view>
    </Dialog>
  );
}
