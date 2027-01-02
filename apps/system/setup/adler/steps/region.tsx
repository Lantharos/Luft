import { createMemo, createSignal } from "@lantharos/adler";
import { Button, NavTile, openDialog, PickerDialog, t, Tiles } from "@lantharos/kontur";
import { Clock, Greeting, Keycaps } from "../drawings/regional.tsx";
import { Page } from "../frame.tsx";
import { next } from "../state/flow.ts";
import { keyboards, languages, zones } from "../state/sample.ts";

const [language, setLanguage] = createSignal<string>("de");
const [keyboard, setKeyboard] = createSignal<string>("de");
const [zone, setZone] = createSignal<string>("Europe/Berlin");

const pick = (
  title: string,
  current: () => string,
  options: readonly (readonly [string, string])[],
  choose: (value: string) => void,
) =>
  openDialog((close) => (
    <PickerDialog title={title} current={current} options={options} choose={choose} onClose={close} />
  ));

const named = (all: readonly (readonly [string, string, ...unknown[]])[]) => all.map(([id, name]) => [id, name] as const);

/** What the computer speaks, types and goes by. */
export function Region() {
  const speaks = createMemo(() => languages.find(([id]) => id === language())!);
  const types = createMemo(() => keyboards.find(([id]) => id === keyboard())!);
  const lives = createMemo(() => zones.find(([id]) => id === zone())!);
  return (
    <Page
      title={t("setup-region-title")}
      actions={<Button primary label={t("setup-continue")} onClick={next} />}
    >
      <Tiles columns={3} narrowest={180}>
        <NavTile
          label={t("setup-region-language")}
          value={() => speaks()[1]}
          picture={
            <view class="items-center justify-center" style={{ height: 232 }}>
              <Greeting word={() => speaks()[2]} />
            </view>
          }
          onClick={() => pick(t("setup-region-language"), language, named(languages), setLanguage)}
        />
        <NavTile
          label={t("setup-region-keyboard")}
          value={() => types()[1]}
          picture={<Keycaps letters={() => types()[2]} />}
          onClick={() => pick(t("setup-region-keyboard"), keyboard, named(keyboards), setKeyboard)}
        />
        <NavTile
          label={t("setup-region-time-zone")}
          value={() => lives()[1]}
          picture={<Clock offset={() => lives()[2]} />}
          onClick={() => pick(t("setup-region-time-zone"), zone, named(zones), setZone)}
        />
      </Tiles>
    </Page>
  );
}
