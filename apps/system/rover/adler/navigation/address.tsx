import {
  type Accessor,
  type Child,
  createEffect,
  createSignal,
  feed,
  measureText,
  onKey,
  post,
  untrack,
} from "@lantharos/adler";
import { Icon, colors, dialogOpen, focus, focused, press, squeeze, t, textFocused } from "@luft/porcelain";
import { label, type Browser, type Place } from "../model.ts";
import type { Tabs } from "./tabs.tsx";
import { LocationInput } from "./completion.tsx";

export type Pin = Place & {
  key: string;
  directory: boolean;
  look: { icon: string | null; color: string | null } | null;
};
export const sidebar = feed<{ keys: string[]; pins: Pin[] }>("rover.sidebar");
export const pins = () => sidebar()?.pins;
export function Address({ app, tabs }: { app: Browser; tabs: Tabs }) {
  const [address, update] = createSignal("");
  const id = Symbol("location");
  let selectPath = true;
  const editing = () => focused() === id;

  const result = feed<[string]>("rover.destination");
  const error = feed<[string]>("rover.locationError");
  const saved = () => pins()?.some((place) => place.uri === app.location()) ?? false;
  const canPin = () =>
    !!app.location()?.startsWith("file:") && !app.places()?.some((place) => place.uri === app.location());
  const pin = () => post("rover.pin", app.location());
  const start = () => {
    if (!app.location()) return;
    selectPath = true;
    update(app.folder()!.address);
    focus(id);
  };
  const finish = () => {
    focus(null);
  };
  const go = () => {
    if (address().trim()) post("rover.address", [app.location(), address()]);
    finish();
  };
  createEffect(() => {
    const uri = result()?.[0];
    if (uri) untrack(() => app.visit(uri));
  });
  createEffect(() => {
    const message = error()?.[0];
    if (message !== undefined)
      untrack(() => app.ask({ type: "error", message: message || t("rover-connect-invalid-address") }));
  });
  onKey((key) => {
    if (dialogOpen() || app.menu()) return;
    if (key.ctrl && key.key === "l") start();
    else if (!textFocused() && key.ctrl && !key.shift && key.key === "d" && canPin()) pin();
    else if (!textFocused() && key.key === "slash") {
      selectPath = false;
      update("/");
      focus(id);
    }
  });
  return (
    <view class="w-0 grow min-w-0 items-center">
      {() =>
        editing() ? (
          <LocationInput
            app={app}
            id={id}
            value={address}
            change={update}
            submit={go}
            cancel={finish}
            selectAll={selectPath}
          />
        ) : (
          <Breadcrumbs
            trail={() => app.folder()?.path ?? []}
            start={start}
            visit={app.visit}
            add={(place) => tabs.add(place)}
            dropTarget={app.dropTarget}
            reload={app.reload}
          >
            {() =>
              canPin() && (
                <view
                  class="group size-[27px] shrink-0 items-center justify-center rounded-lg hover:bg-hover"
                  style={() => ({ pressed: press() })}
                  accessibility={() => ({
                    role: "button",
                    label: t(saved() ? "rover-menu-remove-from-sidebar" : "rover-menu-add-to-sidebar"),
                  })}
                  onClick={pin}
                >
                  {() => (
                    <Icon
                      name={saved() ? "star" : "star-outline"}
                      size={15}
                      color={saved() ? colors.accent : colors.muted}
                      groupHoverColor={saved() ? undefined : colors.text}
                    />
                  )}
                </view>
              )
            }
          </Breadcrumbs>
        )
      }
    </view>
  );
}

export function Breadcrumbs({
  trail,
  start,
  visit,
  add,
  dropTarget,
  reload,
  children,
}: {
  trail: Accessor<Place[]>;
  start: () => void;
  visit: (uri: string) => void;
  add?: (place: Place) => void;
  dropTarget?: Browser["dropTarget"];
  reload: () => void;
  children?: Child;
}) {
  const [room, setRoom] = createSignal(0);
  return (
    <view
      class="grow min-w-0 h-[39px] pl-[11px] pr-[6px] gap-1 rounded-[12px] items-center bg-recess"
      style={{
        borderWidth: 1,
        borderColor: colors.line,
        boxShadow: { y: 1, blur: 1, color: { dark: "#ffffff0b", light: "#ffffff" } },
      }}
      accessibility={{ role: "button", label: t("rover-path-edit") }}
      onClick={start}
    >
      <view class="grow min-w-0 items-center overflow-hidden gap-1" onLayout={(w) => setRoom(w)}>
        {() => {
          const path = trail();
          let startAt = path.length - 1;
          const space = Math.max(0, room() - 8);
          const textWidth = (index: number) =>
            Math.ceil(
              measureText(label(path[index]!), {
                fontSize: 14.5,
                fontWeight: index === path.length - 1 ? 600 : 500,
              }).width,
            );
          let remaining = startAt < 0 ? 0 : space - textWidth(startAt);
          while (startAt > 0 && remaining >= 29) {
            const needed = textWidth(startAt - 1) + 29;
            if (needed > remaining) break;
            remaining -= needed;
            startAt--;
          }
          const shown = path.slice(startAt);
          const showIcon = shown.length === 1 ? space >= 64 : remaining >= 24;
          return shown.map((place, index) => {
            const here = index === shown.length - 1;
            const name = label(place);
            return (
              <view class="min-w-0 items-center gap-1">
                {index > 0 && <Icon name="chevron-right" color={colors.muted} size={13} />}
                <view
                  class="items-center h-7 px-1 rounded-lg gap-2 hover:bg-hover min-w-0"
                  style={() => ({ pressed: squeeze() })}
                  onFiles={dropTarget?.(place.uri, () => visit(place.uri))}
                  onClick={() => (here ? start() : visit(place.uri))}
                  onMiddleClick={add ? () => add(place) : undefined}
                  accessibility={{ role: "button", label: here ? t("rover-path-edit") : name }}
                >
                  {index === 0 && showIcon && <Icon name={place.icon} size={16} color={colors.accent} />}
                  <view
                    class="min-w-0 truncate text-[14.5px]"
                    style={{
                      fontWeight: here ? 600 : 500,
                      color: here ? colors.text : colors.muted,
                      maxWidth: showIcon ? space - 24 : space,
                    }}
                  >
                    {name}
                  </view>
                </view>
              </view>
            );
          });
        }}
      </view>
      {children}
      <view
        class="group size-[27px] shrink-0 items-center justify-center rounded-lg hover:bg-hover"
        style={() => ({ pressed: press() })}
        onClick={reload}
        accessibility={{ role: "button", label: t("rover-more-refresh") }}
      >
        <Icon name="view-refresh" size={15} color={colors.muted} groupHoverColor={colors.text} />
      </view>
    </view>
  );
}
