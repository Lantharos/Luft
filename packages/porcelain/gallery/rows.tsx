import { createSignal } from "@lantharos/adler";
import { Button, Group, LinkRow, Row, Section, Sections, SelectRow, SwitchRow, ValueRow } from "../index.ts";
import { announce } from "./state.ts";

export function Rows() {
  const [wifi, setWifi] = createSignal(true);
  const [quiet, setQuiet] = createSignal(false);
  const [language, setLanguage] = createSignal("sq");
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
