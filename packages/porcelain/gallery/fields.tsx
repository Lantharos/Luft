import { createSignal } from "@lantharos/adler";
import { Checkbox, colors, Icon, PasswordField, SearchField, Section, Sections, TextField } from "../index.ts";

export function Fields() {
  const [name, setName] = createSignal("Holiday photos");
  const [empty, setEmpty] = createSignal("");
  const [secret, setSecret] = createSignal("correct horse");
  const [address, setAddress] = createSignal("");
  const [query, search] = createSignal("printer");
  const [agreed, agree] = createSignal(true);
  const [subscribed, subscribe] = createSignal(false);
  return (
    <Sections>
      <Section title="Text">
        <view class="flex-col gap-2" style={{ maxWidth: 420 }}>
          <TextField label="Name" value={name} onChange={setName} />
          <TextField label="Description" placeholder="Description" value={empty} onChange={setEmpty} />
        </view>
      </Section>
      <Section title="Password">
        <view class="flex-col" style={{ maxWidth: 420 }}>
          <PasswordField label="Password" value={secret} onChange={setSecret} />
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
