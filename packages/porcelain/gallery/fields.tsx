import { createSignal } from "@lantharos/adler";
import { colors, Icon, Section, Sections, TextField } from "../index.ts";

export function Fields() {
  const [name, setName] = createSignal("Holiday photos");
  const [empty, setEmpty] = createSignal("");
  const [secret, setSecret] = createSignal("correct horse");
  const [address, setAddress] = createSignal("");
  return (
    <Sections>
      <Section title="Text">
        <view class="flex-col gap-2" style={{ maxWidth: 420 }}>
          <TextField label="Name" value={name} onChange={setName} />
          <TextField label="Description" placeholder="Description" value={empty} onChange={setEmpty} />
        </view>
      </Section>
      <Section title="Secrets">
        <view class="flex-col" style={{ maxWidth: 420 }}>
          <TextField secret label="Password" value={secret} onChange={setSecret} />
        </view>
      </Section>
      <Section title="With an icon">
        <view class="flex-col" style={{ maxWidth: 420 }}>
          <TextField
            label="Server address"
            placeholder="Server address"
            value={address}
            onChange={setAddress}
            leading={<Icon name="network-server" color={colors.muted} />}
          />
        </view>
      </Section>
    </Sections>
  );
}
