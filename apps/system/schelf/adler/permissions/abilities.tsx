import { colors, Dialog, Icon, Scroll, t } from "@luft/kontur";
import { permissions, type Ability, type Access } from "../store/access.ts";

export function Abilities({ rows }: { rows: Ability[] }) {
  return (
    <view class="flex-col gap-3 text-body">
      {rows.map(({ icon, title, description }) => (
        <view class="items-start gap-3">
          <view class="mt-0.5">
            <Icon name={icon} size={17} color={colors.muted} />
          </view>
          <view class="flex-col grow w-0 gap-0.5">
            <view class="font-medium">{title}</view>
            {description && <view class="text-muted">{description}</view>}
          </view>
        </view>
      ))}
    </view>
  );
}

export function AccessDialog({ access, close }: { access: Access; close: () => void }) {
  const rows = permissions(access);
  const note = access.fullAccess
    ? access.reason
      ? t("app-full-access-declared", { reason: access.reason })
      : t("app-full-access-unsandboxed")
    : access.extension && t(access.inShell ? "app-abilities-inside-luft" : "app-abilities-sandboxed");
  const content = (
    <view class="flex-col gap-4">
      {note && <view class="text-body text-muted">{note}</view>}
      <Abilities rows={rows} />
    </view>
  );
  return (
    <Dialog title={t(access.extension ? "app-abilities" : "access-title")} size="medium" onClose={close}>
      <view class="min-h-0 flex-col" style={{ maxHeight: 310 }}>
        <Scroll>{content}</Scroll>
      </view>
    </Dialog>
  );
}
