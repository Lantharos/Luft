import type { Accessor } from "@lantharos/adler";
import { Sidebar, SidebarItem, t } from "@lantharos/kontur";
import { label } from "../folder/entries.ts";
import { folderMark, folderTint } from "../listing/art/types.ts";
import { capacity, MountedDrives } from "../sidebar/index.tsx";
import { listed } from "../sidebar/places.tsx";
import { places } from "./commands.ts";

export function PickerSidebar(props: {
  location: Accessor<string | undefined>;
  query: Accessor<string>;
  search: (value: string) => void;
  pin?: (uri: string) => void;
  visit: (uri: string) => void;
}) {
  const computer = places().find((place) => place.icon === "drive-harddisk");
  return (
    <Sidebar search={{ label: t("rover-filter-folder"), value: props.query, onChange: props.search }}>
      {() => {
        if (!computer)
          return places().map((place) => (
            <SidebarItem
              icon={place.icon}
              label={place.name}
              selected={() => props.location() === place.uri}
              onClick={() => props.visit(place.uri)}
            />
          ));
        const rows = listed().rows.filter((place) => place.key !== "trash" && (place.directory || !!props.pin));
        return rows.map((place, i) => (
          <SidebarItem
            icon={folderMark(place.look) ?? place.icon}
            tint={folderTint(place.look?.color)}
            label={label(place)}
            groupStart={i > 0 && rows[i - 1]!.key.includes("/") !== place.key.includes("/")}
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
