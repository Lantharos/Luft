import { colors, NavTile, t } from "@lantharos/kontur";

const READ = 4;
const WRITE = 2;

const access = (mode: number) => {
  const others = (mode >> 3) | mode;
  if (others & WRITE) return "change";
  return others & READ ? "open" : "private";
};

/** Who may do what, as a dot for each right that’s given. */
function Dots({ mode }: { mode: number }) {
  return (
    <view class="shrink-0 gap-1 size-[30px] items-center justify-center">
      {[6, 3, 0].map((who) => (
        <view class="flex-col gap-1">
          {[4, 2, 1].map((right) => (
            <view
              class="size-[7px] rounded-full"
              style={{ round: true, background: (mode >> who) & right ? colors.accent : colors.pressed }}
            />
          ))}
        </view>
      ))}
    </view>
  );
}

export function RightsTile({ mode, onClick }: { mode: number; onClick: () => void }) {
  return (
    <NavTile
      label={t("rover-properties-permissions")}
      value={t("rover-properties-access", { access: access(mode) })}
      leading={<Dots mode={mode} />}
      onClick={onClick}
    />
  );
}
