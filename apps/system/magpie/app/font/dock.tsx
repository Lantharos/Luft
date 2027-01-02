import { createSignal, untrack, type Accessor } from "@lantharos/adler";
import { Button, colors, createTooltip, formats, Icon, IconButton, MenuPopup, press, Slider, t } from "@lantharos/kontur";
import type { FontAxis } from "../commands.ts";
import { Dock, STRIP } from "../shell/dock.tsx";
import { Reel } from "./reel.tsx";
import { pair } from "./characters.ts";
import { createFamily, type Look, type OpenFont } from "./face.ts";

const WIDE = 62;
export const [SMALLEST, LARGEST] = [12, 160];

const rounded = (value: number) => new Intl.NumberFormat(formats(), { maximumFractionDigits: 1 }).format(value);

function LookButton({ font, look, index }: { font: OpenFont; look: Look; index: number }) {
  const family = createFamily(font.path, () => look);
  const { hover, tooltip } = createTooltip(look.name);
  const chosen = () => font.chosen() === index;
  const letters = pair(look.face.characters);
  return (
    <view
      class="size-full items-center justify-center rounded-row"
      style={() => ({
        fontFamily: family(),
        fontSize: 23,
        background: chosen() ? colors.pressed : undefined,
        color: chosen() ? colors.text : colors.muted,
        hover: { background: chosen() ? colors.pressed : colors.hover },
        pressed: press(0.96),
      })}
      accessibility={() => ({ role: "radio", label: look.name, checked: chosen() })}
      onHover={hover}
      onClick={() => font.choose(look)}
    >
      {() => family() && letters}
      {tooltip}
    </view>
  );
}

function AxisSlider({ font, axis: { tag, name, min, max } }: { font: OpenFont; axis: FontAxis }) {
  const value = () => font.look().axes[tag]!;
  return (
    <view class="flex-col">
      <view class="justify-between text-body">
        <view class="font-medium">{name}</view>
        <view class="text-muted tabular-nums">{() => rounded(value())}</view>
      </view>
      <view>
        <Slider
          label={name}
          min={min}
          max={max}
          step={max - min > 20 ? 1 : 0.1}
          value={value}
          format={rounded}
          onChange={(value) => font.vary(tag, value)}
        />
      </view>
    </view>
  );
}

/** What can be varied about the font, with a slider for each. */
function Axes({ font }: { font: OpenFont }) {
  const [open, show] = createSignal(false);
  return (
    <view>
      <IconButton
        icon="sliders-horizontal"
        label={t("magpie-font-axes")}
        selected={open}
        onClick={() => show(!untrack(open))}
      />
      {() =>
        open() && (
          <MenuPopup
            side="top"
            align="end"
            gap={8}
            width={280}
            onClose={() => show(false)}
            onKey={({ key }) => key === "Escape" && show(false)}
          >
            <view class="flex-col gap-2 px-3 py-2">
              {() => font.face().axes.map((axis) => <AxisSlider font={font} axis={axis} />)}
            </view>
          </MenuPopup>
        )
      }
    </view>
  );
}

function Installed({ font }: { font: OpenFont }) {
  return () => {
    const status = font.status();
    if (!status) return;
    if (status === "missing")
      return <Button primary label={t("magpie-font-install")} disabled={font.busy} onClick={() => void font.install()} />;
    return (
      <view class="items-center gap-2 px-2 text-body font-medium">
        <Icon name="check" size={17} />
        {t("magpie-font-installed")}
      </view>
    );
  };
}

/** The looks of a font, and how large its sample is. */
export function FontDock({ font, size, resize }: { font: OpenFont; size: Accessor<number>; resize: (size: number) => void }) {
  const { looks, chosen, face } = font;
  return (
    <Dock
      start={<Installed font={font} />}
      end={
        <>
          {() => face().axes.length > 0 && <Axes font={font} />}
          <view style={{ width: 128, margin: [0, 6, 0, 4] }}>
            <Slider
              label={t("magpie-font-size")}
              min={SMALLEST}
              max={LARGEST}
              step={1}
              value={size}
              format={(size) => t("magpie-font-pixels", { size })}
              onChange={resize}
            />
          </view>
        </>
      }
    >
      {looks.length > 1 && (
        <view class="grow" style={{ height: STRIP }}>
          <Reel
            count={looks.length}
            wide={WIDE}
            open={() => Math.max(0, chosen())}
          >
            {(index) => <LookButton font={font} look={looks[index]!} index={index} />}
          </Reel>
        </view>
      )}
    </Dock>
  );
}
