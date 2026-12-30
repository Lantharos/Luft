import { apps, createSignal } from "@lantharos/adler";
import {
  AppIcon,
  Avatar,
  Button,
  CheckRow,
  Choices,
  Group,
  LinkRow,
  Row,
  Section,
  Sections,
  percent,
  SelectRow,
  SliderRow,
  StepperRow,
  SwitchRow,
  ValueRow,
} from "../index.ts";
import { announce } from "./state.ts";

const names = new Intl.DisplayNames("en", { type: "region" });
const regions = "AL AT BA BE BG CH CZ DE DK EE ES FI FR GB GR HR HU IE IS IT LT LU LV ME MK NL NO PL PT RO SE SI SK XK"
  .split(" ")
  .map((code) => [code, names.of(code)!] as const)
  .sort(([, a], [, b]) => a.localeCompare(b));

export function Rows() {
  const [wifi, setWifi] = createSignal(true);
  const [quiet, setQuiet] = createSignal(false);
  const [language, setLanguage] = createSignal("sq");
  const [region, setRegion] = createSignal("AL");
  const [size, setSize] = createSignal(12);
  const [volume, setVolume] = createSignal(0.62);
  const [speed, setSpeed] = createSignal(0.4);
  const [kept, keep] = createSignal("week");
  const [photos, includePhotos] = createSignal(true);
  const [music, includeMusic] = createSignal(false);
  return (
    <Sections>
      <Section title="Settings">
        <Group>
          <SwitchRow icon="network-wireless-signal-excellent" label="Wi-Fi" checked={wifi} onChange={setWifi} />
          <SwitchRow
            icon="notifications-disabled"
            label="Do not disturb"
            detail="Alarms still ring"
            checked={quiet}
            onChange={setQuiet}
          />
          <SelectRow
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
          <SelectRow icon="globe" label="Region" current={region} options={regions} choose={setRegion} />
          <StepperRow icon="type" label="Text size" current={size} min={8} max={24} apply={setSize} />
          <SliderRow icon="volume-2" label="Volume" current={volume} apply={setVolume} format={percent} />
          <SliderRow icon="mouse" label="Pointer speed" current={speed} apply={setSpeed} />
          <SwitchRow icon="airplane-mode" label="Unavailable" checked={() => false} disabled onChange={() => {}} />
        </Group>
      </Section>
      <Section title="Links and values">
        <Group>
          <LinkRow icon="audio-volume-high" label="Sound" value="Speakers" onClick={() => {}} />
          <LinkRow icon="printer" label="Printers" onClick={() => {}} />
          <ValueRow icon="cpu" label="Memory" value="32 GB" />
        </Group>
      </Section>
      <Section title="Pictures">
        <Group>
          <LinkRow leading={<AppIcon src={apps().find(({ icon }) => icon)?.icon} />} label="An app" onClick={() => {}} />
          <LinkRow leading={<AppIcon src={null} />} label="An app without an icon" onClick={() => {}} />
          <LinkRow leading={<Avatar name="Arta Berisha" />} label="Arta Berisha" onClick={() => {}} />
        </Group>
      </Section>
      <Section title="One of a few">
        <Choices
          label="Keep deleted files"
          current={kept}
          options={[
            ["day", "For a day"],
            ["week", "For a week"],
            ["always", "Until you empty the Trash", "They take up space until then"],
          ]}
          choose={keep}
        />
      </Section>
      <Section title="Any of these">
        <Group>
          <CheckRow label="Photos" checked={photos} onChange={includePhotos} />
          <CheckRow label="Music" checked={music} onChange={includeMusic} />
        </Group>
      </Section>
      <Section
        title="Folders"
        action={<Button label="Add" icon="list-add" onClick={() => announce({ title: "Folder added" })} />}
      >
        <Group>
          <Row icon="folder" label="Documents">
            <Button label="Remove" destructive onClick={() => announce({ title: "Folder removed" })} />
          </Row>
          <Row icon="folder" label="A long folder name that has to give way to the button beside it when space runs out">
            <Button label="Remove" destructive onClick={() => announce({ title: "Folder removed" })} />
          </Row>
        </Group>
      </Section>
    </Sections>
  );
}
