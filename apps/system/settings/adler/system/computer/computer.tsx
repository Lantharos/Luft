import { createMemo, type Child } from "@lantharos/adler";
import { Icon, materials } from "@lantharos/kontur";
import { hardware } from "../../shared/system";
import { currentWallpaper } from "../../personalization/wallpaper/current";

const { dark, edge, metal } = materials;

/** This computer, with its own wallpaper behind whatever else is on the screen. */
export function ComputerPicture({ size = 1, children }: { size?: number; children?: Child }) {
  const wallpaper = createMemo(currentWallpaper);
  const portable = createMemo(() => hardware()?.battery);
  const bezel = Math.round(3 + size * 2);
  return (
    <view class="items-center justify-center flex-col shrink-0" style={{ width: 156 * size, height: 112 * size }}>
      <view
        class="bg-[#111112] rounded-small"
        style={() => ({
          width: (portable() ? 132 : 152) * size,
          height: 88 * size,
          padding: [bezel, bezel, bezel, bezel],
          borderWidth: 1,
          borderColor: edge,
          boxShadow: { y: 4, blur: 10, color: "#00000033" },
        })}
      >
        {() =>
          wallpaper() ? (
            <image class="w-full h-full" style={{ radius: 4 }} src={wallpaper()!} fit="cover" />
          ) : (
            <view class="grow items-center justify-center">
              <Icon name="monitor" size={25 * size} color="#ffffff" />
            </view>
          )
        }
        {children && (
          <view
            class="absolute overflow-hidden flex-col items-center justify-center"
            style={{ inset: [bezel, bezel, bezel, bezel], radius: 4 }}
          >
            <view class="absolute inset-0 bg-[#00000080]" />
            {children}
          </view>
        )}
      </view>
      {() =>
        portable() ? (
          <view class="w-full rounded-full items-start justify-center" style={{ height: 6 * size, background: metal }}>
            <view class="rounded-full bg-[#4f4e4c]" style={{ width: 24 * size, height: 2 * size }} />
          </view>
        ) : (
          <>
            <view style={{ width: 24 * size, height: 12 * size, background: dark }} />
            <view
              class="rounded-full"
              style={{
                width: 62 * size,
                height: 4 * size,
                background: metal,
                boxShadow: { y: 2, blur: 3, color: "#00000026" },
              }}
            />
          </>
        )
      }
    </view>
  );
}
