import type { Accessor } from "@lantharos/adler";
import { colors, Icon, PictureTile, Select, t, type IconName } from "@lantharos/kontur";
import { filesystemLabel, FILESYSTEMS } from "../../format.ts";
import { support } from "../../state/drives.ts";
import type { Filesystem } from "../../state/types.ts";

export type Use = "everywhere" | "linux" | "other";

const pictures: Record<Use, IconName[]> = {
  everywhere: ["monitor", "camera", "tv"],
  linux: ["hard-drive"],
  other: ["sliders-horizontal"],
};
const best: Partial<Record<Use, Filesystem>> = { everywhere: "exfat", linux: "ext4" };

/** What a format is called, and what’s missing when this computer can’t make it. */
function described(filesystem: Filesystem) {
  const name = filesystemLabel(filesystem);
  const known = support(filesystem);
  if (!known || known.available) return name;
  return known.missing
    ? t("disks-format-needs", { filesystem: name, missing: known.missing })
    : t("disks-format-needs-software", { filesystem: name });
}

interface PurposeProps {
  current: Accessor<Filesystem>;
  choose: (value: Filesystem) => void;
  use: Accessor<Use>;
  setUse: (use: Use) => void;
}

/** Chooses a format by what the drive is for, or by its name. */
export function Purpose({ current, choose, use, setUse }: PurposeProps) {
  return (
    <>
      <PictureTile
        label={t("disks-format-purpose")}
        current={use}
        options={[
          ["everywhere", t("disks-format-purpose-everywhere")],
          ["linux", t("disks-format-purpose-linux")],
          ["other", t("disks-format-purpose-other")],
        ]}
        choose={(next) => {
          setUse(next);
          choose(best[next] ?? current());
        }}
        picture={(id, selected) => (
          <view class="items-center gap-2" style={{ height: 40 }}>
            {pictures[id].map((icon) => (
              <Icon
                name={icon}
                size={id === "everywhere" ? 22 : 28}
                color={() => (selected() ? colors.accent : colors.text)}
              />
            ))}
          </view>
        )}
      />
      {() =>
        use() === "other" && (
          <Select
            wide
            label={t("disks-format-filesystem")}
            current={current}
            options={FILESYSTEMS.map((each) => [each, described(each)] as const)}
            choose={choose}
          />
        )
      }
    </>
  );
}
