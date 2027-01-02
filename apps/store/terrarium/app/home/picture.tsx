import { Icon, Ring, Spinner, colors, t, type IconName } from "@lantharos/kontur";
import type { Kind } from "../commands.ts";
import { machineOf, pictureOf } from "../state/machines.ts";

export const kindIcons: Record<Kind, IconName> = { luft: "monitor", windows: "windows", disc: "disc-3" };

const DIM = 0.38;

/** A machine’s screen: as it is while it runs, dim while it rests, and blank before it has shown anything. */
export function ScreenPicture({ id }: { id: string }) {
  const machine = () => machineOf(id);
  const preparing = () => machine()?.state === "preparing";
  const picture = () => (machine()?.state === "off" ? undefined : pictureOf(id));
  const blank = () => {
    const now = machine();
    if (!preparing()) return <Icon name={kindIcons[now?.kind ?? "disc"]} size={34} color={colors.muted} />;
    const fraction = () => machine()?.preparing?.fraction ?? null;
    const label = t("terrarium-state-preparing");
    return () =>
      fraction() === null ? <Spinner size={28} color={colors.muted} /> : <Ring label={label} fraction={() => fraction()!} size={52} />;
  };
  return () =>
    picture() && !preparing() ? (
      <view class="absolute inset-0" style={{ background: "#000000" }}>
        <image
          class="size-full"
          src={picture()!}
          fit="cover"
          style={() => ({ opacity: machine()?.state === "running" ? 1 : DIM })}
        />
      </view>
    ) : (
      <view class="absolute inset-0 items-center justify-center bg-raised">{blank()}</view>
    );
}
