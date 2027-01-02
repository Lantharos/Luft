import { createSignal, createTask } from "@lantharos/adler";
import { Button, Choices, Dialog, openDialog, t } from "@lantharos/kontur";
import { preview, type Product as Page } from "../commands.ts";
import { channelName } from "../store/channels.ts";
import { check } from "../updates/look.ts";
import type { Product } from "./model.ts";

export function channelTitle(channel: string) {
  return channel === "system" ? t("app-channel-with-luft") : channelName(channel);
}

function hints(page: Page, channel: string, installed: boolean) {
  const found: string[] = [];
  if (page.invited.includes(channel))
    found.push(
      page.developer ? t("app-channel-invited", { developer: page.developer }) : t("app-channel-invited-anyone"),
    );
  else if (channel === "nightly" || channel === "beta") found.push(t(`app-channel-${channel}`));
  else if (channel === "system" && channel === page.choice && page.channel && !page.endedChannel)
    found.push(t("app-channel-luft", { channel: channelTitle(page.channel) }));
  if (channel === page.choice && page.releaseChannel && page.releaseChannel !== page.channel)
    found.push(t("app-channel-newest", { channel: channelTitle(page.releaseChannel) }));
  if (installed && channel === "stable" && page.channel !== "stable") found.push(t("app-channel-keep-stable"));
  return found.join(" ") || undefined;
}

interface ChannelDialogProps {
  product: Product;
  page: Page;
  close: () => void;
}

function ChannelDialog({ product, page, close }: ChannelDialogProps) {
  const installed = !!product.record();
  const [selected, select] = createSignal(page.choice!);
  const following = createTask(async () => {
    await product.follow(selected());
    if (installed) void check();
    close();
  });
  const { busy: pending, error } = following;
  const leave = () => !pending() && close();
  return (
    <Dialog
      title={t("app-channel")}
      onClose={leave}
      actions={
        <>
          <Button label={t("ui-dialog-cancel")} onClick={leave} />
          <Button
            primary
            label={t("store-follow")}
            busy={pending}
            disabled={() => preview() || selected() === page.choice}
            onClick={() => void following.run()}
          />
        </>
      }
    >
      <Choices
        label={t("app-channel")}
        value={selected}
        onChange={select}
        disabled={pending}
        options={page.choices.map((channel) => [channel, channelTitle(channel), hints(page, channel, installed)])}
      />
      {() => error() && <view class="text-body text-danger">{error()!.message}</view>}
    </Dialog>
  );
}

/** Chooses between the finished version of an app and earlier looks at the next one. */
export const chooseChannel = (product: Product, page: Page) =>
  openDialog((close) => <ChannelDialog product={product} page={page} close={close} />);
