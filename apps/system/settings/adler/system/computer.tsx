import { createMemo, type Child } from "@lantharos/adler";
import { Icon } from "@luft/kontur";
import { dark, edge, metal } from "../shared/materials";
import { hardware } from "../shared/system";
import { currentWallpaper } from "../wallpaper/current";

/** This computer, with its own wallpaper behind whatever else is on the screen. */
export function ComputerPicture({ children }: { children?: Child }) {
  const wallpaper = createMemo(currentWallpaper);
  const portable = createMemo(() => hardware()?.battery);
  return (
    <view class="items-center justify-center flex-col w-[156px] h-[112px] shrink-0">
      <view
        class="bg-[#111112] rounded-small p-[5px]"
        style={() => ({
          width: portable() ? 132 : 152,
          height: 88,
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
              <Icon name="monitor" size={25} color="#ffffff" />
            </view>
          )
        }
        {children && (
          <view class="absolute overflow-hidden items-center justify-center" style={{ inset: [5, 5, 5, 5], radius: 4 }}>
            <view class="absolute inset-0 bg-[#00000080]" />
            {children}
          </view>
        )}
      </view>
      {() =>
        portable() ? (
          <view class="w-full h-1.5 rounded-full items-start justify-center" style={{ background: metal }}>
            <view class="w-6 h-0.5 rounded-full bg-[#4f4e4c]" />
          </view>
        ) : (
          <>
            <view class="w-6 h-3" style={{ background: dark }} />
            <view
              class="h-1 w-[62px] rounded-full"
              style={{ background: metal, boxShadow: { y: 2, blur: 3, color: "#00000026" } }}
            />
          </>
        )
      }
    </view>
  );
}
