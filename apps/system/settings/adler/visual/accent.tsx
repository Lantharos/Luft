import { batch, createMemo, createSignal, onCleanup, onKey, post } from "@lantharos/adler";
import { Button, Dialog, Icon, TextField, colors, focus, t, textFocused } from "@luft/porcelain";
import { change, read, row } from "../controls";
import { setDialog } from "../sections/shared";
import { fromHex, heightOf, hex, point } from "./spectrum";

const custom = () => read<string>("luft.accent-color");
const close = () => setDialog(null);

function Picker() {
  const title = t("settings-appearance-accent");
  const initial = fromHex(custom() || "#3584e4");
  const [current, select] = createSignal(initial);
  const color = createMemo(() => hex(current()));
  const [input, type] = createSignal(hex(initial));
  const valid = () => /^#[\da-f]{6}$/i.test(input());
  const [width, resize] = createSignal(360);
  const left = () => current().hue / 360;
  const top = () => heightOf(current().chroma);
  const pick = (x: number, y: number) => {
    focus(null);
    select(point(x, y));
    type(color());
  };
  const done = () => {
    if (!valid()) return;
    change({ "luft.accent": "custom", "luft.accent-color": color() });
    close();
  };
  post("settings.spectrum", true);
  onCleanup(() => post("settings.spectrum", false));
  onKey(({ key, alt, logo, ctrl }) => {
    if (textFocused() || alt || logo || ctrl) return;
    if (key === "Return" || key === "KP_Enter") done();
    if (key === "Left" || key === "Right") pick(left() + (key === "Left" ? -4 : 4) / 360, top());
    if (key === "Up" || key === "Down") pick(left(), heightOf(current().chroma + (key === "Up" ? 0.01 : -0.01)));
  });
  let startX = 0,
    startY = 0,
    pointerX = 0,
    pointerY = 0;
  const at = (x: number, y: number) => pick(x / width(), y / 180);
  return (
    <Dialog
      width={400}
      title={title}
      onClose={close}
      actions={
        <>
          <Button label={t("ui-dialog-cancel")} onClick={close} />
          <Button label={t("ui-dialog-done")} primary disabled={() => !valid()} onClick={done} />
        </>
      }
    >
      <view
        class="h-[180px]"
        onLayout={resize}
        onMove={(x, y) => {
          pointerX = x;
          pointerY = y;
        }}
        onClick={() => at(pointerX, pointerY)}
        onDrag={{
          start: (x, y) => {
            startX = x;
            startY = y;
            at(x, y);
          },
          move: (dx, dy) => at(startX + dx, startY + dy),
        }}
        accessibility={() => ({ role: "slider", label: title + " " + color() })}
      >
        <image src="frame:settings.spectrum" class="w-full h-full rounded-[13px]" fit="cover" />
        <view
          class="absolute size-5 rounded-full"
          style={() => ({
            x: left() * width() - 10,
            y: top() * 180 - 10,
            background: color(),
            borderWidth: 3,
            borderColor: "#ffffff",
            boxShadow: { y: 1, blur: 5, color: "#00000088" },
          })}
        />
      </view>
      <view class="items-center gap-3">
        <view class="size-9 rounded-[11px]" style={() => ({ background: color() })} />
        <view class="grow w-0">
          <TextField
            label={t("settings-appearance-accent")}
            value={input}
            selectAll
            onSubmit={done}
            onChange={(value) => {
              batch(() => {
                type(value);
                if (valid()) select(fromHex(value));
              });
            }}
          />
        </view>
      </view>
    </Dialog>
  );
}

export function Accent() {
  return row(
    t("settings-appearance-accent"),
    <view class="gap-1 items-center flex-wrap justify-end" style={{ shrink: 1 }}>
      {["wallpaper", "white", "custom"].map((id) => {
        const label = t("settings-appearance-accent-" + id);
        const selected = () => read("luft.accent") === id;
        return (
          <view
            class="items-center gap-2 rounded-full px-3 h-9"
            style={() => ({
              background: selected() ? colors.selected : undefined,
              hover: { background: colors.hover },
              pressed: { background: colors.pressed },
            })}
            accessibility={() => ({ role: "button", label, checked: selected() })}
            onClick={() => (id === "custom" ? setDialog(() => Picker) : change({ "luft.accent": id }))}
          >
            {() =>
              id === "wallpaper" ? (
                <Icon name="image" size={17} />
              ) : id === "custom" && !custom() ? (
                <Icon name="palette" size={17} />
              ) : (
                <view
                  class="size-4 rounded-full"
                  style={() => ({
                    background: id === "white" ? "#ffffff" : custom() || colors.accent,
                    borderWidth: 1,
                    borderColor: colors.line,
                  })}
                />
              )
            }
            <view class="text-sm font-medium">{label}</view>
          </view>
        );
      })}
    </view>,
  );
}
