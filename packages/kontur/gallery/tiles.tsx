import { createSignal } from "@lantharos/adler";
import {
  Attached,
  attachedGap,
  beside,
  Button,
  colors,
  FigureTile,
  Icon,
  IconButton,
  NavTile,
  OptionTile,
  percent,
  picked,
  PictureTile,
  Section,
  Sections,
  SecurityKeyTile,
  SelectTile,
  SliderTile,
  Spread,
  Stepper,
  Strip,
  Tiles,
  ToggleTile,
  washOf,
} from "../index.ts";

const layouts = [
  ["list", "List", "view-list"],
  ["grid", "Grid", "view-grid"],
  ["columns", "Columns", "columns-3"],
] as const;

const looks = { light: "sun", dark: "weather-clear-night", auto: "cloud-sun" };
type Look = keyof typeof looks;

const PIECE = 120;
const PIECE_GAP = 6;
const pieces = ["Albanian", "German", "Croatian", "Swedish"];

function Pieces() {
  const [open, pick] = createSignal(1);
  const [room, resize] = createSignal(0);
  const piece = () => ({ left: open() * (PIECE + PIECE_GAP), width: PIECE });
  return (
    <view class="flex-col" style={{ gap: attachedGap }} onLayout={resize}>
      <view style={{ gap: PIECE_GAP }}>
        {pieces.map((name, index) => (
          <view
            class="h-14 items-center justify-center rounded-row text-body font-medium"
            style={() => ({ width: PIECE, background: open() === index ? picked() : colors.raised })}
            onClick={() => pick(index)}
          >
            {name}
          </view>
        ))}
      </view>
      <Attached piece={piece} controls={() => beside(piece(), 260, room())}>
        <view class="items-center justify-center gap-2 p-2">
          <Button label="Rename" onClick={() => {}} />
          <Button label="Remove" destructive onClick={() => {}} />
        </view>
      </Attached>
    </view>
  );
}

export function TilePage() {
  const [layout, setLayout] = createSignal<string>("grid");
  const [look, setLook] = createSignal<Look>("auto");
  const [wifi, setWifi] = createSignal(true);
  const [dim, setDim] = createSignal(true);
  const [level, setLevel] = createSignal(30);
  const [connected, connect] = createSignal(true);
  const [language, setLanguage] = createSignal("sq");
  const [volume, setVolume] = createSignal(0.62);
  const [size, setSize] = createSignal(1);
  return (
    <Sections>
      <Section title="Open a page">
        <Tiles>
          <NavTile icon="bluetooth-active" label="Bluetooth" value="2 devices" onClick={() => {}} />
          <NavTile icon="system-users" label="Accounts" onClick={() => {}} />
          <NavTile icon="cpu" label="Processor" detail="AMD Ryzen 7 9800X3D 8-Core Processor" />
          <NavTile icon="send" label="Send a report" trailing={false} onClick={() => {}} />
        </Tiles>
      </Section>
      <Section title="Change something">
        <Tiles>
          <ToggleTile icon="wifi" label="Wi-Fi" checked={wifi} onChange={setWifi} />
          <ToggleTile
            icon="sun"
            label="Dim the screen"
            checked={dim}
            onChange={setDim}
            extra={() => <Stepper label="Brightness" current={level} min={0} max={100} step={10} apply={setLevel} />}
          />
          <SelectTile
            icon="languages"
            label="Language"
            current={language}
            options={[
              ["sq", "Shqip"],
              ["de", "Deutsch"],
              ["hr", "Hrvatski"],
            ]}
            choose={setLanguage}
          />
          <SliderTile label="Volume" current={volume} apply={setVolume} format={percent} />
        </Tiles>
        <Tiles columns={3}>
          <ToggleTile
            tall
            icon="headphones"
            label="Headphones"
            detail="Connected"
            checked={connected}
            onChange={connect}
            action={<IconButton icon="settings" label="Details" onClick={() => {}} />}
          />
          <ToggleTile tall icon="camera" label="Camera" checked={() => false} onChange={() => {}} />
          <ToggleTile tall disabled icon="mic" label="Unavailable" checked={() => false} onChange={() => {}} />
        </Tiles>
      </Section>
      <Section title="One big, the rest beside it">
        <Spread>
          <PictureTile
            label="Look"
            current={look}
            options={[
              ["light", "Light"],
              ["dark", "Dark"],
              ["auto", "Automatic"],
            ]}
            choose={setLook}
            picture={(id, selected) => (
              <Icon name={looks[id]} size={30} color={() => (selected() ? colors.accent : colors.text)} />
            )}
          />
          <SliderTile
            big
            label="Text size"
            current={size}
            min={0.8}
            max={1.6}
            step={0.05}
            apply={setSize}
            format={percent}
          />
          <FigureTile icon="hard-drive" label="Storage" value="420 GB" detail="free of 1 TB" fraction={() => 0.58} />
        </Spread>
      </Section>
      <Section title="Choose a picture">
        <Tiles columns={3} narrowest={130}>
          {layouts.map(([id, label, icon]) => (
            <OptionTile label={label} selected={() => layout() === id} onClick={() => setLayout(id)}>
              <Icon name={icon} size={30} color={colors.muted} />
            </OptionTile>
          ))}
        </Tiles>
      </Section>
      <Section title="Large pictures">
        <Strip
          items={[25, 90, 150, 220, 290].map((hue, index) => ({
            label: `Picture ${index + 1}`,
            onClick: () => {},
            content: (
              <view
                class="items-center justify-center rounded-group"
                style={{ width: 280, height: 170, background: washOf(hue).rest }}
              >
                <Icon name="image" size={34} color={colors.muted} />
              </view>
            ),
          }))}
        />
      </Section>
      <Section title="Controls for a picked piece">
        <Pieces />
      </Section>
      <Section title="Security key">
        <Tiles columns={3} narrowest={200}>
          <SecurityKeyTile state={() => "out"}>Plug in your security key</SecurityKeyTile>
          <SecurityKeyTile state={() => "in"}>YubiKey 5</SecurityKeyTile>
          <SecurityKeyTile state={() => "touch"}>Touch your security key</SecurityKeyTile>
        </Tiles>
      </Section>
    </Sections>
  );
}
