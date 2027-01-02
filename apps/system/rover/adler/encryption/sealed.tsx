import { type Accessor, type Child } from "@lantharos/adler";
import { createNewPassword, IconButton, NavTile, t } from "@lantharos/kontur";
import { Cover, overview } from "../details/overview.tsx";
import { Art } from "../listing/art.tsx";
import { Padlock } from "../listing/padlock.tsx";
import type { Browser, Entry } from "../model.ts";
import type { SecurityKey } from "./types.ts";

interface SealedProps {
  app: Pick<Browser, "places">;
  entries: Entry[];
  locked?: Accessor<boolean>;
}

/** What a dialog is about to lock or open, with a padlock on it. */
export function Sealed({ app, entries, locked }: SealedProps) {
  const [entry] = entries;
  return (
    <view class="shrink-0 items-center justify-center rounded-group bg-raised w-[164px] min-h-[176px]">
      <view class="items-center justify-center w-[116px] h-[100px]">
        {entries.length === 1 ? (
          <Art entry={{ ...entry!, locked: false, thumbnail: null }} app={app} size={92} height={92} />
        ) : (
          <view class="w-[156px] h-[116px]" style={{ scale: 0.8 }}>
            <Cover
              photos={overview(entries).photos}
              icon="files"
              samples={entries.filter((entry) => !entry.directory).slice(0, 3)}
            />
          </view>
        )}
      </view>
      <view class="absolute" style={{ inset: [null, 20, 26, null] }}>
        <Padlock locked={locked} />
      </view>
    </view>
  );
}

/** The picture on one side, and what’s asked about it on the other. */
export function Beside({ picture, children }: { picture: Child; children: Child }) {
  return (
    <view class="items-stretch gap-5">
      {picture}
      <view class="grow w-0 flex-col justify-center gap-3.5">{children}</view>
    </view>
  );
}

export const newPassword = () =>
  createNewPassword({
    label: t("rover-encrypt-password"),
    confirm: t("rover-encrypt-confirm"),
    mismatch: t("rover-encrypt-mismatch"),
  });

export function KeyTile({ of, remove }: { of: SecurityKey; remove: () => void }) {
  const name = of.name || t("rover-key-unnamed");
  return (
    <NavTile
      icon="security-key"
      label={name}
      trailing={<IconButton icon="x" label={t("rover-key-remove", { name })} onClick={remove} />}
    />
  );
}

export function AddTile({ label, onClick }: { label: string; onClick: () => void }) {
  return <NavTile icon="plus" label={label} trailing={<view />} onClick={onClick} />;
}

/** An encryption key in groups that are easy to follow, after the part that says what kind it is. */
export function Characters({ text, size }: { text: string; size: number }) {
  const kind = text.lastIndexOf("1") + 1;
  const groups = text.slice(kind).match(new RegExp(`.{1,${size}}`, "g"))!;
  return (
    <view class="flex-col gap-2 font-mono text-body">
      <view>{text.slice(0, kind)}</view>
      <view class="flex-wrap gap-2">
        {groups.map((group) => (
          <view>{group}</view>
        ))}
      </view>
    </view>
  );
}

export function Problem({ text }: { text: Accessor<string> }) {
  return () => text() && <view class="text-body text-danger">{text()}</view>;
}
