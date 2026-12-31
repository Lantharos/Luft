import { app, createSignal, type Child } from "@lantharos/adler";
import { AppIcon, Button, colors, Icon, NavTile, t, TextField, Tiles } from "@luft/kontur";
import { preview } from "../store/data.ts";
import type { Send } from "./panel.tsx";

export interface Launcher {
  own: string;
  custom: string | null;
  icon: boolean;
  symbolic: string | null;
}

const PICTURE = 64;

/** The name and pictures an app goes by on this computer. */
export function Customize({ desktop, data, send }: { desktop: string; data: Launcher; send: Send }) {
  const [name, rename] = createSignal(data.custom ?? "");
  const apply = () => {
    if (!preview()) send("rename", { name: name().trim() });
  };
  const choice = (action: "icon" | "symbolic", title: string, detail: string, picture: Child) => (
    <NavTile
      label={title}
      detail={detail}
      picture={picture}
      disabled={() => !!preview()}
      onClick={() => send(action, { title })}
    />
  );
  return (
    <view class="flex-col gap-4">
      <Tiles narrowest={180}>
        {[
          choice(
            "icon",
            t("app-icon"),
            t(data.icon ? "app-icon-custom" : "app-icon-own"),
            <AppIcon src={() => app(desktop.replace(/\.desktop$/, "")).icon} size={PICTURE} />,
          ),
          choice(
            "symbolic",
            t("app-symbolic-icon"),
            t(data.symbolic ? "app-symbolic-custom" : "app-symbolic-drawn"),
            data.symbolic ? (
              <image style={{ width: PICTURE, height: PICTURE }} src={data.symbolic} tint={colors.text} fit="contain" />
            ) : (
              <Icon name="wand-sparkles" size={40} color={colors.muted} />
            ),
          ),
        ]}
      </Tiles>
      <view class="flex-col gap-2">
        <view class="items-center gap-2">
          <view class="grow min-w-0">
            <TextField value={name} onChange={rename} onSubmit={apply} label={t("app-name")} placeholder={data.own} />
          </view>
          <Button
            label={t("app-rename-confirm")}
            disabled={() => !!preview() || name().trim() === (data.custom ?? "")}
            onClick={apply}
          />
        </view>
        {data.custom && (
          <view class="text-body text-muted px-1">{t("app-rename-description", { name: data.own })}</view>
        )}
      </view>
      {(data.icon || data.symbolic) && (
        <view class="justify-end">
          <Button label={t("app-icon-reset-title")} disabled={() => !!preview()} onClick={() => send("reset")} />
        </view>
      )}
    </view>
  );
}
