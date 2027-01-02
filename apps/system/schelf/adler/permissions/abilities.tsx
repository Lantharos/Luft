import { Dialog, NavTile, t, Tiles } from "@lantharos/kontur";
import { permissions, type Ability, type Access } from "../store/access.ts";

export function Abilities({ rows }: { rows: Ability[] }) {
  return (
    <Tiles narrowest={190} fill>
      {rows.map(({ icon, title, reach, hint }) => (
        <NavTile icon={icon} label={title} value={reach} hint={hint} />
      ))}
    </Tiles>
  );
}

export function AccessDialog({ access, close }: { access: Access; close: () => void }) {
  const { fullAccess, extension, inShell, reason } = access;
  const note = fullAccess
    ? reason && t("app-full-access-declared", { reason })
    : inShell && t("app-abilities-inside-luft");
  return (
    <Dialog
      title={t(fullAccess ? "app-full-access" : extension ? "app-abilities" : "access-title")}
      size="medium"
      onClose={close}
    >
      {note && <view class="text-body text-muted">{note}</view>}
      <Abilities rows={permissions(access)} />
    </Dialog>
  );
}
