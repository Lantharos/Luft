import { createEffect, createSignal, post, untrack } from "@lantharos/adler";
import { Button, Dialog, Icon, t } from "@luft/porcelain";
import { details, preview, type Product } from "./data.ts";

interface Choice {
  id: string;
  page: Product;
}
const [choice, choose] = createSignal<Choice | null>(null);

function channelTitle(channel: string) {
  return channel === "system" ? t("app-channel-with-luft") : channel.charAt(0).toUpperCase() + channel.slice(1);
}
export function Channels({ id, page, unavailable = false }: Choice & { unavailable?: boolean }) {
  const label =
    unavailable && page.channel ? t("product-unavailable-channel", { channel: channelTitle(page.channel) }) : t("app-channel");
  const action = unavailable ? t("product-change-channel") : channelTitle(page.choice!);
  return (
    <view
      class="items-center gap-3 rounded-xl px-3 h-11 hover:bg-hover"
      accessibility={{ role: "button", label: label + " " + action }}
      onClick={() => choose({ id, page })}
    >
      <view class="grow min-w-0">{label}</view>
      <view class="text-muted text-sm">{action}</view>
      <Icon name="go-next" size={16} />
    </view>
  );
}

export function ChannelDialog() {
  const current = choice();
  if (!current) return null;
  const { id, page } = current;
  const [selected, select] = createSignal(page.choice!);
  const [pending, setPending] = createSignal(false);
  const initial = untrack(details);
  createEffect(() => {
    const result = details();
    if (result !== initial && result?.id === id) choose(null);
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
            class="h-10 gap-2 rounded-lg px-3 items-center hover:bg-hover"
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
          const hint = page.invited?.includes(channel)
            ? "invited-anyone"
            : channel === "nightly" || channel === "beta"
              ? channel
              : null;
          return hint && <view class="text-muted text-sm px-3">{t("app-channel-" + hint)}</view>;
        }}
      </view>
    </Dialog>
  );
}
