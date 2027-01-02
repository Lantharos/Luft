import { createEffect, onCleanup, createMemo, createSignal, type Accessor, type Style } from "@lantharos/adler";
import { post } from "@lantharos/adler/shell";
import { Icon, formats } from "@lantharos/kontur";
import {
  faces,
  type Face,
  type Part,
  type Place,
  type Widget,
} from "./options";
import { read } from "../../shared/controls";
import { ticker } from "../../system/language/clock";
import { currentWallpaper } from "../wallpaper/current";
import { WidgetFace } from "./face";

export function picture() {
  const path = read<string>("luft.lock-screen-picture");
  return (path.endsWith("/") ? read<string>("luft.lock-screen-picture-shown") : path) || currentWallpaper();
}

export const placeKey = (part: Part) => "luft.lock-screen-" + part + "-place";
export const placement = (part: Part) => read<Place>(placeKey(part));

function anchor(part: Part, height: number): Style {
  const place = placement(part);
  const edge = height * 0.055;
  return {
    gap: height * 0.017,
    padding: [edge, edge, edge, edge],
    justify: place.startsWith("middle") ? "center" : place.startsWith("top") ? "start" : "end",
    align: place.endsWith("center") ? "center" : place.endsWith("end") ? "end" : "start",
  };
}

export function LockPicture({ signIn = () => false }: { signIn?: Accessor<boolean> }) {
  const [height, resize] = createSignal(180);
  const now = ticker();
  const path = createMemo(picture);
  const material = createMemo(() => read<string>("luft.lock-screen-material"));
  const dark = createMemo(() => read("interface.color-scheme") === "prefer-dark");
  const face = createMemo(() => read<Face>("luft.lock-screen-clock"));
  const above = createMemo(() => read("luft.lock-screen-date") === "above");
  const widgets = createMemo(() => read<Widget[]>("luft.lock-screen-widgets"));
  createEffect(() => {
    post("settings.lock", path() ? { picture: path(), material: material(), dark: dark() } : null);
  });
  onCleanup(() => post("settings.lock", null));
  const date = new Intl.DateTimeFormat(formats(), { weekday: "long", month: "long", day: "numeric" });
  const clock = createMemo(
    () =>
      new Intl.DateTimeFormat(formats(), {
        hour: face() === "stacked" ? "2-digit" : "numeric",
        minute: "2-digit",
        second: face() !== "stacked" && read("interface.clock-show-seconds") ? "2-digit" : undefined,
        hourCycle: read("interface.clock-format") === "12h" ? "h12" : "h23",
      }),
  );
  const time = () =>
    face() === "stacked"
      ? clock()
          .formatToParts(now())
          .filter(({ type }) => type === "hour" || type === "minute")
          .map(({ value }) => value)
          .join("\n")
      : clock().format(now());
  const color = () => read<string>("luft.lock-screen-clock-color") || (dark() ? "#f8f5eb" : "#24211e");
  const caption = () => (
    <view style={() => ({ color: color(), fontWeight: 500, fontSize: Math.max(8, height() * 0.035) })}>
      {() => date.format(now())}
    </view>
  );
  return (
    <view class="absolute inset-0" onLayout={(_, h) => resize(h)}>
      {() =>
        path() && <image class="absolute inset-0 w-full h-full group-hover:opacity-90" src="frame:settings.lock" fit="cover" />
      }
      <view class="absolute inset-0 flex-col" style={() => anchor("clock", height())}>
        {() => above() && caption()}
        <view
          class="text-center tabular-nums"
          style={() => {
            const selected = faces[face()];
            return {
              fontSize: selected.height * read<number>("luft.lock-screen-clock-size") * 0.009 * height() * (signIn() ? 0.5 : 1),
              fontFamily: selected.family,
              fontWeight: selected.weight,
              tracking: selected.tracking,
              color: color(),
              textShadow: { y: 1, blur: 3, color: "#00000033" },
            };
          }}
        >
          {time}
        </view>
        {() => !above() && caption()}
      </view>
      {() =>
        signIn() ? (
          <view class="absolute inset-0 flex-col" style={() => anchor("sign-in", height())}>
            <view class="items-center flex-col gap-1.5">
              <view class="rounded-full bg-white/25 items-center justify-center size-9">
                <Icon name="user-round" size={23} color="#ffffff" />
              </view>
              <view class="rounded-full bg-black/30 h-3 w-20" />
            </view>
          </view>
        ) : (
          <view class="absolute inset-0 flex-col" style={() => anchor("widgets", height())}>
            <view class="gap-1">
              {() => widgets().map((name) => <WidgetFace name={name} now={now} size={Math.round(height() * 0.17)} />)}
            </view>
          </view>
        )
      }
    </view>
  );
}
