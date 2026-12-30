import { createSignal } from "@lantharos/adler";
import {
  Checkbox,
  colors,
  createNewPassword,
  FieldRow,
  Group,
  Icon,
  Labelled,
  PasswordField,
  SearchField,
  Section,
  Sections,
  TextField,
} from "../index.ts";

export function Fields() {
  const [name, setName] = createSignal("Holiday photos");
  const [empty, setEmpty] = createSignal("");
  const [secret, setSecret] = createSignal("correct horse");
  const [address, setAddress] = createSignal("");
  const [port, setPort] = createSignal("80a");
  const [query, search] = createSignal("printer");
  const [agreed, agree] = createSignal(true);
  const [subscribed, subscribe] = createSignal(false);
  const chosen = createNewPassword({
    label: "New password",
    confirm: "Confirm password",
    mismatch: "The passwords don’t match",
  });
  return (
    <Sections>
      <Section title="Text">
        <view class="flex-col gap-2" style={{ maxWidth: 420 }}>
          <TextField label="Name" value={name} onChange={setName} />
          <TextField label="Description" placeholder="Description" value={empty} onChange={setEmpty} />
        </view>
      </Section>
      <Section title="In a form">
        <view class="flex-col gap-4" style={{ maxWidth: 420 }}>
          <Labelled label="Server">
            <TextField label="Server" value={address} onChange={setAddress} />
          </Labelled>
          <Labelled label="Port" problem={() => !/^\d+$/.test(port()) && "Use a number"}>
            <TextField label="Port" value={port} onChange={setPort} />
          </Labelled>
        </view>
      </Section>
      <Section title="Beside other settings">
        <Group>
          <FieldRow label="Name" value={name} onChange={setName} />
          <FieldRow label="Password" value={secret} onChange={setSecret} secret />
        </Group>
      </Section>
      <Section title="Password">
        <view class="flex-col" style={{ maxWidth: 420 }}>
          <PasswordField label="Password" value={secret} onChange={setSecret} />
        </view>
      </Section>
      <Section title="New password">
        <view class="flex-col gap-4" style={{ maxWidth: 420 }}>
          {chosen.fields(() => {})}
        </view>
      </Section>
      <Section title="With an icon">
        <view class="flex-col gap-2" style={{ maxWidth: 420 }}>
          <TextField
            label="Server address"
            placeholder="Server address"
            value={address}
            onChange={setAddress}
            leading={<Icon name="network-server" color={colors.muted} />}
          />
          <SearchField label="Search settings" value={query} onChange={search} />
        </view>
      </Section>
      <Section title="Checkboxes">
        <view class="flex-col gap-1 pl-4 items-start">
          <Checkbox label="Keep a copy on this computer" checked={agreed} onChange={agree} />
          <Checkbox label="Remember this password" checked={subscribed} onChange={subscribe} />
          <Checkbox label="Unavailable" checked disabled onChange={() => {}} />
        </view>
      </Section>
    </Sections>
  );
}
