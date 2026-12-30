import { createSignal, feed, highContrast, post, scheme, textScale, type Child } from "@lantharos/adler";
import { focusSearch } from "../input/focus.ts";
import {
  DialogLayer,
  MenuButton,
  PageBody,
  PageTransition,
  Scroll,
  Segmented,
  Shell,
  Sidebar,
  SidebarItem,
  Toast,
} from "../index.ts";
import { Controls } from "./controls.tsx";
import { Fields } from "./fields.tsx";
import { Lists } from "./lists.tsx";
import { Overlays } from "./overlays.tsx";
import { Palette } from "./palette.tsx";
import { Rows } from "./rows.tsx";
import { announce, dialog, toast } from "./state.ts";
import { States } from "./states.tsx";
import { TilePage } from "./tiles.tsx";

const [page, setPage] = createSignal("controls");
const [query, search] = createSignal("");

/** `whole` pages fill the window and scroll on their own. */
const pages: Record<string, { title: string; icon: string; body: () => Child; whole?: boolean }> = {
  controls: { title: "Controls", icon: "sliders-horizontal", body: Controls },
  rows: { title: "Rows", icon: "view-list", body: Rows },
  tiles: { title: "Tiles", icon: "view-grid", body: TilePage },
  lists: { title: "Lists", icon: "files", body: Lists, whole: true },
  fields: { title: "Text fields", icon: "insert-text", body: Fields },
  overlays: { title: "Dialogs and menus", icon: "app-window", body: Overlays },
  states: { title: "Page states", icon: "circle-alert", body: States },
  palette: { title: "Colors and text", icon: "palette", body: Palette },
};

const square = feed<boolean>("porcelain.square");
const look = (name: string, value: boolean | number) => post("gallery.look", [name, value]);
const settings = () => [
  [
    { label: "Square corners", checked: square()!, run: () => look("square", !square()) },
    { label: "High contrast", checked: highContrast(), run: () => look("contrast", !highContrast()) },
    { label: "Larger text", checked: textScale() > 1, run: () => look("scale", textScale() > 1 ? 1 : 1.25) },
  ],
];

export function Gallery() {
  const matches = () =>
    Object.entries(pages).filter(([, { title }]) => title.toLowerCase().includes(query().trim().toLowerCase()));
  return (
    <Shell
      title={() => pages[page()]!.title}
      actions={
        <>
          <Segmented
            label="Color scheme"
            current={scheme}
            options={[
              ["light", "Light"],
              ["dark", "Dark"],
            ]}
            icons={(value) => (value === "dark" ? "weather-clear-night" : "weather-clear")}
            choose={(value) => look("dark", value === "dark")}
          />
          <MenuButton toolbar icon="preferences-system" label="Look" groups={settings} />
        </>
      }
      sidebar={
        <Sidebar
          placeholder="Search"
          value={query}
          onChange={search}
          onSubmit={() => {
            const first = matches()[0];
            if (first) setPage(first[0]);
          }}
        >
          {() =>
            matches().map(([id, { title, icon }]) => (
              <SidebarItem
                icon={icon}
                label={title}
                selected={() => page() === id}
                onClick={() => {
                  focusSearch(false);
                  setPage(id);
                }}
              />
            ))
          }
        </Sidebar>
      }
      overlay={
        <>
          <Toast current={toast} dismiss={() => announce(null)} />
          <DialogLayer current={dialog} />
        </>
      }
    >
      <view class="grow min-h-0">
        <PageTransition location={page} view={page}>
          {() => {
            const { body, whole } = pages[page()]!;
            if (whole) return body();
            return (
              <Scroll fill>
                <PageBody>{body()}</PageBody>
              </Scroll>
            );
          }}
        </PageTransition>
      </view>
    </Shell>
  );
}
