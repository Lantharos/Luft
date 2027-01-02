import { type Child, createSignal, createTask, untrack } from "@lantharos/adler";
import { Button, colors, Icon, language, NavTile, SecurityKeyPicture, showMessage, Spinner, t, Tiles } from "@lantharos/kontur";
import { computer, fingerprints, type Fingerprints } from "../../commands.ts";
import { addFinger } from "../../dialogs/signIn/fingerprint.tsx";
import { addKey } from "../../dialogs/signIn/securityKey.tsx";
import { nameOf } from "../../drawings/hands.tsx";
import { Page } from "../../frame.tsx";
import { next } from "../../state/flow.ts";

const HEIGHT = 232;

const Added = () => (
  <view
    class="absolute size-8 items-center justify-center rounded-full"
    style={{ round: true, inset: [12, 12, null, null], background: colors.accent }}
  >
    <Icon name="check" size={17} color={colors.accentText} />
  </view>
);

const Scene = ({ added, children }: { added: () => boolean; children: Child }) => (
  <view class="w-full items-center justify-center" style={{ height: HEIGHT }}>
    {children}
    {() => added() && <Added />}
  </view>
);

/** Quicker ways to sign in than typing the password. */
export function SignIn() {
  const { fingerprint, securityKey } = untrack(computer);
  const [fingers, learn] = createSignal<string[]>([]);
  const [keyed, key] = createSignal(false);
  let reader: Fingerprints | null = null;
  const asking = createTask(async () => {
    reader ??= await fingerprints();
    if (reader) addFinger(reader, (finger) => learn((known) => [...known, finger]));
    else showMessage(t("setup-sign-in-finger"), t("setup-fingerprint-no-reader"));
  });
  const both = fingerprint && securityKey;
  return (
    <Page
      title={t("setup-sign-in-title")}
      actions={() =>
        fingers().length || keyed() ? (
          <Button primary label={t("setup-continue")} onClick={next} />
        ) : (
          <Button label={t("setup-not-now")} onClick={next} />
        )
      }
    >
      <view class="justify-center">
        <view class="flex-col" style={{ width: both ? "100%" : 370 }}>
          <Tiles columns={both ? 2 : 1}>
            {[
              fingerprint && (
                <NavTile
                  label={t("setup-sign-in-finger")}
                  value={() => fingers().length > 0 && new Intl.ListFormat(language()).format(fingers().map((finger) => nameOf(finger)))}
                  trailing={() => (asking.busy() ? <Spinner /> : <Icon name="chevron-right" size={14} color={colors.muted} />)}
                  picture={
                    <Scene added={() => fingers().length > 0}>
                      <Icon name="fingerprint" size={92} />
                    </Scene>
                  }
                  onClick={() => !asking.busy() && void asking.run()}
                />
              ),
              securityKey && (
                <NavTile
                  label={t("setup-sign-in-key")}
                  picture={
                    <Scene added={keyed}>
                      <SecurityKeyPicture state={() => (keyed() ? "in" : "out")} />
                    </Scene>
                  }
                  onClick={() => addKey(() => key(true))}
                />
              ),
            ]}
          </Tiles>
        </view>
      </view>
    </Page>
  );
}
