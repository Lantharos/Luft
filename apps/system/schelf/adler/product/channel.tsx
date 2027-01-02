import { createEffect, createSignal, untrack } from "@lantharos/adler";
import { post } from "@lantharos/adler/shell";
import { Button, Choices, Dialog, openDialog, t } from "@lantharos/kontur";
import { check } from "../store/actions.ts";
import { channelName } from "../store/channels.ts";
import { details, preview, type Product as Page } from "../store/data.ts";

export function channelTitle(channel: string) {
  return channel === "system" ? t("app-channel-with-luft") : channelName(channel);
}

function hints(page: Page, channel: string, installed: boolean) {
  const found: string[] = [];
  if (page.invited?.includes(channel))
    found.push(
      page.developer ? t("app-channel-invited", { developer: page.developer }) : t("app-channel-invited-anyone"),
    );
  else if (channel === "nightly" || channel === "beta") found.push(t("app-channel-" + channel));
  else if (channel === "system" && channel === page.choice && page.channel && !page.endedChannel)
    found.push(t("app-channel-luft", { channel: channelTitle(page.channel) }));
  if (channel === page.choice && page.releaseChannel && page.releaseChannel !== page.channel)
    found.push(t("app-channel-newest", { channel: channelTitle(page.releaseChannel) }));
  if (installed && channel === "stable" && page.channel !== "stable") found.push(t("app-channel-keep-stable"));
  return found.join(" ") || undefined;
}

interface ChannelDialogProps {
  id: string;
  page: Page;
  installed: boolean;
  close: () => void;
}

function ChannelDialog({ id, page, installed, close }: ChannelDialogProps) {
  const [selected, select] = createSignal(page.choice!);
  const [pending, wait] = createSignal(false);
  const initial = untrack(details);
  createEffect(() => {
    const result = details();
    if (result === initial || result?.id !== id) return;
    if (untrack(pending) && installed && result.data) check();
    close();
  });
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
            disabled={() => !!preview() || selected() === page.choice}
            onClick={() => {
              wait(true);
              post("schelf.channel", { id, channel: selected() });
            }}
          />
        </>
      }
    >
      <Choices
        label={t("app-channel")}
        value={selected}
        onChange={select}
        disabled={pending}
        options={page.choices!.map((channel) => [channel, channelTitle(channel), hints(page, channel, installed)])}
      />
    </Dialog>
  );
}

/** Chooses between the finished version of an app and earlier looks at the next one. */
export const chooseChannel = (id: string, page: Page, installed: boolean) =>
  openDialog((close) => <ChannelDialog id={id} page={page} installed={installed} close={close} />);
