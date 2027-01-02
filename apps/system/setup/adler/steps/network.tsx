import { createSignal } from "@lantharos/adler";
import { Button, colors, Dialog, Icon, openDialog, PasswordField, Spinner, t, Tiles } from "@lantharos/kontur";
import { Page } from "../frame.tsx";
import { next } from "../state/flow.ts";
import { networks } from "../state/sample.ts";
import { after } from "@lantharos/adler";

const [joined, join] = createSignal<string | null>(null);
const [joining, attempt] = createSignal<string | null>(null);
const SIGNALS = ["wifi-zero", "wifi-zero", "wifi-low", "wifi"];

const connect = (ssid: string) => {
  attempt(ssid);
  after(1200, () => {
    attempt(null);
    join(ssid);
  });
};

const askPassword = (ssid: string) =>
  openDialog((close) => {
    const [password, write] = createSignal("");
    const ready = () => password().length >= 8;
    const submit = () => {
      if (!ready()) return;
      connect(ssid);
      close();
    };
    return (
      <Dialog
        title={ssid}
        onClose={close}
        actions={<Button primary label={t("setup-network-join")} disabled={() => !ready()} onClick={submit} />}
      >
        <PasswordField
          autoFocus
          label={t("setup-network-password")}
          placeholder={t("setup-network-password")}
          value={password}
          onChange={write}
          onSubmit={submit}
        />
      </Dialog>
    );
  });

function Tile({ icon, name, secured, lit, busy, onClick }: {
  icon: string;
  name: string;
  secured?: boolean;
  lit: () => boolean;
  busy: () => boolean;
  onClick: () => void;
}) {
  return (
    <view
      class="grow flex-col justify-between p-4 rounded-group bg-raised"
      style={{ height: 138, hover: { background: colors.hover }, pressed: { background: colors.selected } }}
      accessibility={() => ({ role: "button", label: name, checked: lit() })}
      onClick={onClick}
    >
      <view class="items-center justify-between">
        <view
          class="size-[38px] items-center justify-center rounded-full"
          style={() => ({ background: lit() ? colors.accent : colors.control, settle: "smooth" })}
        >
          {() =>
            busy() ? <Spinner size={18} /> : <Icon name={icon} size={20} color={lit() ? colors.accentText : colors.text} />
          }
        </view>
        {() =>
          lit() ? <Icon name="check" size={16} /> : secured && <Icon name="lock" size={14} color={colors.muted} />
        }
      </view>
      <view class="text-label font-medium truncate">{name}</view>
    </view>
  );
}

/** The networks in reach, the nearest first. */
export function NetworkStep() {
  return (
    <Page
      title={t("setup-network-title")}
      actions={() =>
        joined() ? (
          <Button primary label={t("setup-continue")} onClick={next} />
        ) : (
          <Button label={t("setup-network-skip")} onClick={next} />
        )
      }
    >
      <Tiles columns={3} narrowest={180}>
        {[
          ...networks.map(({ ssid, signal, secured }) => (
            <Tile
              icon={SIGNALS[signal]!}
              name={ssid}
              secured={secured}
              lit={() => joined() === ssid}
              busy={() => joining() === ssid}
              onClick={() => joined() !== ssid && (secured ? askPassword(ssid) : connect(ssid))}
            />
          )),
          <Tile icon="ellipsis" name={t("setup-network-more")} lit={() => false} busy={() => false} onClick={() => {}} />,
        ]}
      </Tiles>
    </Page>
  );
}
