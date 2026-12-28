import { Icon, t } from "@luft/porcelain";
import { kind, label, type Browser, type Entry } from "./model.ts";

const folderColor = { light: "#cc8438", dark: "#ebb870" };
const fileColor = { light: "#6685ae", dark: "#a8c4e6" };
const photoShadow = { y: 2, blur: 5, color: "#00000024" };

export function Art(props: { entry: Entry; size: number; height: number; app: Browser }) {
  const { entry, size, height, app } = props;
  if (entry.thumbnail) {
    return (
      <image
        class="w-full rounded-md"
        src={entry.thumbnail}
        fit="contain"
        style={{ height, iconShadow: height >= 100 ? photoShadow : undefined }}
      />
    );
  }
  const folder = app.places()?.find((place) => place.uri === entry.uri);
  return <Icon name={folder?.icon ?? entry.icon} size={size} color={entry.directory ? folderColor : fileColor} />;
}

function Attribute(props: { name: string; value: string }) {
  return (
    <view class="flex-row items-center gap-3">
      <view class="text-[13px] text-muted shrink-0">{props.name}</view>
      <view class="grow min-w-0 truncate text-right text-[13px] text-text">{props.value}</view>
    </view>
  );
}

export function Inspector({ app }: { app: Browser }) {
  return (
    <view class="flex-row shrink-0">
      <view class="w-px bg-line" />
      <view class="flex-col w-[216px] px-[19px] py-4">
        {() => {
          const entry = app.selected();
          const folder = app.current();
          if (!folder) return;
          const parent = entry ? folder : app.folder()?.path.at(-2);
          const icon = app.places()?.find((place) => place.uri === folder.uri)?.icon ?? folder.icon;
          return (
            <view class="flex-col">
              <view class="items-center justify-center h-[145px]">
                {entry ? (
                  <Art app={app} entry={entry} height={145} size={70} />
                ) : (
                  <Icon name={icon} size={70} color={folderColor} />
                )}
              </view>
              <view class="mt-3 text-[17px] font-semibold text-text text-center truncate">
                {entry ? entry.name : label(folder)}
              </view>
              <view class="mt-1 text-sm text-muted text-center truncate">
                {entry ? kind(entry) : t("rover-details-items", { count: app.files().length })}
              </view>
              {entry && (
                <view
                  class="mx-3 mt-4 h-[34px] items-center justify-center rounded-full bg-raised hover:bg-hover"
                  accessibility={{ role: "button", label: t("rover-open") }}
                  onClick={() => app.activate(entry)}
                >
                  <view class="text-text text-sm font-medium">{t("rover-open")}</view>
                </view>
              )}
              <view class="flex-col gap-[14px] mt-7">
                {entry?.size && <Attribute name={t("rover-details-size")} value={entry.size} />}
                {entry?.modified && <Attribute name={t("rover-sort-modified")} value={entry.modified} />}
                {parent && <Attribute name={t("rover-details-where")} value={label(parent)} />}
              </view>
            </view>
          );
        }}
      </view>
    </view>
  );
}
