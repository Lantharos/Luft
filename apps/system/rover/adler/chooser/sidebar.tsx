import type { Accessor } from "@lantharos/adler";
import { Sidebar, SidebarItem, t } from "@luft/porcelain";
import { label, type Place } from "../model.ts";
import { folderTint } from "../navigation/look.tsx";
import { places } from "../navigation/places.tsx";
import { capacity, MountedDrives } from "../navigation/sidebar.tsx";

export function PickerSidebar(props: {
  places: Place[];
  location: Accessor<string | undefined>;
  query: Accessor<string>;
  search: (value: string) => void;
  pin?: (uri: string) => void;
  visit: (uri: string) => void;
}) {
  const computer = props.places.find((place) => place.icon === "drive-harddisk");
  return (
    <Sidebar placeholder={t("rover-filter-folder")} value={props.query} onChange={props.search}>
      {() => {
        if (!computer)
          return props.places.map((place) => (
            <SidebarItem
              icon={place.icon}
              label={place.name}
              selected={() => props.location() === place.uri}
              onClick={() => props.visit(place.uri)}
            />
          ));
        const rows = places({ places: () => props.places }).rows.filter(
          (place) => place.key !== "trash" && (place.directory || !!props.pin),
        );
        return rows.map((place, i) => (
          <SidebarItem
            icon={place.look?.icon || place.icon}
            tint={folderTint(place.look?.color)}
            label={label(place)}
            groupStart={i > 0 && rows[i - 1]!.key.startsWith("/") !== place.key.startsWith("/")}
            selected={() => props.location() === place.uri}
            onClick={() => (place.directory ? props.visit(place.uri) : props.pin!(place.uri))}
          />
        ));
      }}
      <view class="grow min-h-9" />
      {() =>
        computer && (
          <SidebarItem
            icon={computer.icon}
            label={label(computer)}
            meter={capacity()}
            selected={() => props.location() === computer.uri}
            onClick={() => props.visit(computer.uri)}
          />
        )
      }
      <MountedDrives visit={computer ? props.visit : undefined}>
        {(mount) => (
          <view class="flex-col shrink-0">
            <SidebarItem
              icon={mount.icon}
              label={mount.name}
              meter={capacity(mount)}
              selected={() => props.location() === mount.uri}
              onClick={() => props.visit(mount.uri)}
            />
          </view>
        )}
      </MountedDrives>
    </Sidebar>
  );
}
