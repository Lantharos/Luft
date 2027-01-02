import { createSignal } from "@lantharos/adler";
import {
  Button,
  Checkbox,
  Dialog,
  Labelled,
  PasswordField,
  Segmented,
  t,
  TextField,
  type PlainMessageId,
} from "@lantharos/kontur";
import { answerServer, stopConnecting, type Answer, type NetworkAsk } from "../../commands.ts";

type Ask<Kind> = Extract<NetworkAsk, { kind: Kind }>;
type Reply = Partial<Omit<Answer, "id">>;

/** What a server wants to know before it lets anyone in. */
export function SignIn({ ask, close }: { ask: Ask<"password" | "question">; close: () => void }) {
  const answer = (reply: Reply) => {
    void answerServer({
      id: ask.id,
      cancelled: false,
      user: null,
      domain: null,
      password: null,
      anonymous: false,
      remember: false,
      choice: null,
      ...reply,
    });
    close();
  };
  const cancel = () => {
    answer({ cancelled: true });
    void stopConnecting();
  };
  if (ask.kind === "password") return <Credentials ask={ask} answer={answer} cancel={cancel} />;
  return (
    <Dialog
      title={t("rover-connect-title")}
      onClose={cancel}
      actions={ask.choices.map((label, choice) => (
        <Button label={label} onClick={() => answer({ choice })} />
      ))}
    >
      <view class="text-body text-muted">{ask.message}</view>
    </Dialog>
  );
}

interface CredentialsProps {
  ask: Ask<"password">;
  answer: (reply: Reply) => void;
  cancel: () => void;
}

function Credentials({ ask, answer, cancel }: CredentialsProps) {
  const [guest, enterAsGuest] = createSignal(false);
  const [user, setUser] = createSignal(ask.user);
  const [domain, setDomain] = createSignal(ask.domain);
  const [password, setPassword] = createSignal("");
  const [remember, save] = createSignal(false);
  const submit = () =>
    answer(
      guest() ? { anonymous: true } : { user: user(), domain: domain(), password: password(), remember: remember() },
    );
  const named = ask.needsUser && !ask.user;
  const text = (id: PlainMessageId, value: () => string, change: (value: string) => void, first = false) => (
    <Labelled label={t(id)}>
      <TextField label={t(id)} placeholder="" value={value} onChange={change} onSubmit={submit} autoFocus={first} />
    </Labelled>
  );
  return (
    <Dialog
      title={t("rover-ask-title")}
      onClose={cancel}
      actions={
        <>
          <Button label={t("ui-dialog-cancel")} onClick={cancel} />
          <Button primary label={t("rover-connect")} onClick={submit} />
        </>
      }
    >
      <view class="text-body text-muted">{ask.message}</view>
      {ask.anonymous && (
        <Segmented
          label={t("rover-ask-as")}
          options={[
            [false, t("rover-ask-as-user")],
            [true, t("rover-ask-as-guest")],
          ]}
          value={guest}
          onChange={enterAsGuest}
        />
      )}
      {() =>
        !guest() && (
          <>
            {ask.needsUser && text("rover-ask-username", user, setUser, named)}
            {ask.needsDomain && text("rover-ask-domain", domain, setDomain)}
            {ask.needsPassword && (
              <Labelled label={t("rover-ask-password")}>
                <PasswordField
                  label={t("rover-ask-password")}
                  placeholder=""
                  value={password}
                  onChange={setPassword}
                  onSubmit={submit}
                  autoFocus={!named}
                />
              </Labelled>
            )}
            {ask.saving && <Checkbox label={t("rover-ask-remember")} checked={remember} onChange={save} />}
          </>
        )
      }
    </Dialog>
  );
}
