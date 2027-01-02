import { Icon, percent, Sections, Tiles } from "@lantharos/kontur";
import { slideTile, toggleTile } from "../../shared/controls";
import { read } from "../../shared/settings";
import { sample } from "./sample";

const materials = ["luca", "maris", "rina"] as const;
type Material = (typeof materials)[number];

function density(material: Material) {
  if (material === "maris") return 0.89;
  if (material === "luca") return 0.62;
  return 0.16 + read("glass.rina-frost") * 0.48;
}

function Panel({ material }: { material: Material }) {
  return (
    <view
      class="rounded-row items-center justify-center overflow-hidden"
      style={{
        width: "78%",
        height: "60%",
        borderWidth: material === "rina" ? 1 : 0,
        borderColor: "#ffffff70",
        boxShadow: { y: 3, blur: 9, color: "#00000030" },
      }}
    >
      <view class="absolute inset-0 bg-surface" style={() => ({ opacity: density(material) })} />
      <view class="items-center gap-3">
        <view class="size-9 items-center justify-center bg-selected rounded-full">
          <Icon name="wifi" size={19} />
        </view>
        <view class="flex-col gap-2">
          <view class="h-[5px] w-14 bg-text rounded-full" />
          <view class="h-1 w-9 bg-muted rounded-full" />
        </view>
      </view>
    </view>
  );
}

export function Glass() {
  return (
    <Sections>
      <Tiles columns={3} narrowest={150}>
        {materials.map((material) =>
          sample(
            "glass.material",
            material,
            `settings-appearance-glass-${material}`,
            140,
            <Panel material={material} />,
          ),
        )}
      </Tiles>
      {() => (
        <Tiles fill>
          {toggleTile("glass.blurs", "settings-appearance-glass-blurs", "image", {
            on: "wallpaper",
            off: "everything",
          })}
          {toggleTile("glass.wallpaper-on-power-saver", "settings-appearance-glass-power-saver", "leaf")}
          {read("glass.material") === "rina" && (
            <>
              {slideTile("glass.rina-frost", "settings-appearance-glass-frost", { step: 0.05, format: percent })}
              {slideTile("glass.rina-window-frost", "settings-appearance-glass-window-frost", {
                step: 0.05,
                format: percent,
              })}
            </>
          )}
        </Tiles>
      )}
    </Sections>
  );
}
