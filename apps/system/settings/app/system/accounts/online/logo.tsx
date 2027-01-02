import { colors, Icon } from "@lantharos/kontur";
import type { Provider } from "../../../commands";
import { paths } from "./marks";

export function Logo({ provider }: { provider: Provider }) {
  if (provider === "caldav") return <Icon name="calendar" size={18} />;
  if (provider === "webdav") return <Icon name="server" size={18} />;
  const mark = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="' + paths[provider] + '"/></svg>';
  return <image class="size-[18px] shrink-0" src={mark} tint={colors.text} fit="contain" />;
}
