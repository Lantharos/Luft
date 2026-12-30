import { app, feed, launch, post } from "@lantharos/adler";
import { Button, t } from "@luft/kontur";
import { combined, type Item } from "../catalog.ts";
import { locked, Managed } from "../permissions/policy.tsx";
import { confirm } from "../store/actions.tsx";
import { desktop, inventory, preview, type Product } from "../store/data.ts";

type Alternative = Product & { listing: Item; plan: string };
const alternative = feed<Alternative>("schelf.alternative");

export function matched(key?: string) {
  const page = alternative();
  return key && page?.plan === key ? page : undefined;
}
export function Listing({ page, version, show }: { page: Alternative; version?: string; show: (item: Item) => void }) {
  const item = page.listing;
  const flathub = item.origin === "flathub";
  const source = t(flathub ? "install-source-flathub" : "install-source-store");
  const existing = inventory()?.find((record) =>
    flathub ? record.source === "flatpak" && record.id === item.id : record.listing === item.id,
  );
  const installed = existing && desktop(existing);
  const order = version && page.version ? version.localeCompare(page.version, undefined, { numeric: true }) : null;
  const fact = existing
    ? t("install-listed-installed", { source })
    : order == null
      ? t("install-listed", { source })
      : order === 0
        ? t("install-listed-same", { source })
        : t(order < 0 ? "install-listed-newer" : "install-listed-older", { source, version: page.version! });
  const review = () =>
    confirm({
      kind: "install",
      key: page.plan,
      name: item.name,
      source,
      size: page.size,
      access: page.access,
      extension: page.extension,
      inShell: page.inShell,
      fullAccess: !!page.installer && !page.access && !page.extension,
    });
  return (
    <view class="items-center gap-3">
      <view
        class="flex-col grow min-w-0 py-2 px-2 gap-1 rounded-row hover:bg-hover"
        accessibility={{ role: "button", label: item.name }}
        onClick={() => show(combined([], [item])[0]!)}
      >
        <view class="font-semibold text-label">{item.name}</view>
        <view class="text-body text-muted">{fact}</view>
      </view>
      {existing ? (
        installed &&
        existing.block?.action !== "block" &&
        app(installed).launchable && (
          <Button
            label={t("app-open")}
            onClick={() => (existing.desktop && !preview() ? post("schelf.launch", existing.key) : launch(installed))}
          />
        )
      ) : locked(page.plan) ? (
        <Managed app />
      ) : (
        <Button
          primary={order == null || order <= 0}
          disabled={!!preview()}
          label={t(flathub ? "install-from-flathub" : "install-from-store")}
          onClick={review}
        />
      )}
    </view>
  );
}
