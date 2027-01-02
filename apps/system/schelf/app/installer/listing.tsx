import { app } from "@lantharos/adler/shell";
import { Button, t } from "@lantharos/kontur";
import type { Item } from "../catalog.ts";
import { inventory, preview } from "../commands.ts";
import { locked, Managed } from "../permissions/policy.tsx";
import { desktop } from "../store/data.ts";
import { confirm } from "../store/review.tsx";
import { compare, type Offer } from "./model.ts";
import { Open } from "./open.tsx";

interface ListingProps {
  offer: Offer;
  /** The version of the file it’s offered instead of. */
  version: string | null;
  show: (item: Item) => void;
}

/** Offers the app from a store that keeps it up to date. */
export function Listing({ offer, version, show }: ListingProps) {
  const { listing: item, plan } = offer;
  const flathub = item.origin === "flathub";
  const source = t(flathub ? "install-source-flathub" : "install-source-store");
  return () => {
    const existing = inventory()?.find((record) =>
      flathub ? record.source === "flatpak" && record.id === item.id : record.listing === item.id,
    );
    const installed = existing && desktop(existing);
    const order = compare(version, offer.version);
    const primary = order === undefined || order <= 0;
    const fact = existing
      ? t("install-listed-installed", { source })
      : order === undefined
        ? t("install-listed", { source })
        : order === 0
          ? t("install-listed-same", { source })
          : t(order < 0 ? "install-listed-newer" : "install-listed-older", { source, version: offer.version! });
    const { size, access, extension, inShell, fullAccess } = offer;
    const review = () =>
      confirm({ kind: "install", key: plan, name: item.name, source, size, access, extension, inShell, fullAccess });
    return (
      <view class="items-center gap-3">
        <view
          class="flex-col grow min-w-0 py-2 px-2 gap-1 rounded-row hover:bg-hover"
          accessibility={{ role: "button", label: item.name }}
          onClick={() => show(item)}
        >
          <view class="font-semibold text-label">{item.name}</view>
          <view class="text-body text-muted">{fact}</view>
        </view>
        {existing ? (
          installed &&
          existing.block?.action !== "block" &&
          app(installed).launchable && <Open record={existing} id={installed} primary={primary} />
        ) : locked(plan) ? (
          <Managed app />
        ) : (
          <Button
            primary={primary}
            disabled={preview()}
            label={t(flathub ? "install-from-flathub" : "install-from-store")}
            onClick={review}
          />
        )}
      </view>
    );
  };
}
