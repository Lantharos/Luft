import { createSignal } from "@lantharos/adler";
import { colors, Icon, NavTile, OptionTile, Section, Sections, Tiles } from "../index.ts";

const layouts = [
  ["list", "List", "view-list"],
  ["grid", "Grid", "view-grid"],
  ["columns", "Columns", "columns-3"],
] as const;

export function TilePage() {
  const [layout, setLayout] = createSignal<string>("grid");
  return (
    <Sections>
      <Section title="Open a page">
        <Tiles>
          <NavTile icon="network-wireless-signal-excellent" label="Wi-Fi" value="Connected" onClick={() => {}} />
          <NavTile icon="bluetooth-active" label="Bluetooth" value="2 devices" onClick={() => {}} />
          <NavTile icon="battery" label="Power" value="84%" onClick={() => {}} />
          <NavTile icon="system-users" label="Accounts" onClick={() => {}} />
        </Tiles>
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
    </Sections>
  );
}
