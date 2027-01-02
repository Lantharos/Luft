import { createSignal } from "@lantharos/adler";
import { post } from "@lantharos/adler/shell";
import { Button, Checkbox, Dialog, Labelled, PasswordField, Segmented, t, TextField } from "@lantharos/kontur";
import { stopConnecting } from "./state.tsx";

interface Password {
  id: number;
  kind: "password";
  message: string;
  user: string;
  domain: string;
  needsUser: boolean;
  needsPassword: boolean;
  needsDomain: boolean;
  anonymous: boolean;
  saving: boolean;
}
interface Question {
  id: number;
  kind: "question";
  message: string;
  choices: string[];
}
export type Prompt = Password | Question | { id: number; kind: "done" };

/** What a server wants to know before it lets anyone in. */
export function SignIn({ prompt, close }: { prompt: Password | Question; close: () => void }) {
  const answer = (args: object) => {
    post("rover.answer", { id: prompt.id, anonymous: false, remember: false, cancelled: false, ...args });
    close();
  };
  const cancel = () => {
    answer({ cancelled: true });
    stopConnecting();
  };
  if (prompt.kind === "password") return <Credentials prompt={prompt} answer={answer} cancel={cancel} />;
  return (
    <Dialog
      title={t("rover-connect-title")}
      onClose={cancel}
      actions={prompt.choices.map((label, choice) => (
        <Button label={label} onClick={() => answer({ choice })} />
      ))}
    >
      <view class="text-body text-muted">{prompt.message}</view>
    </Dialog>
  );
}

interface CredentialsProps {
  prompt: Password;
  answer: (args: object) => void;
  cancel: () => void;
}

function Credentials({ prompt, answer, cancel }: CredentialsProps) {
  const [guest, enterAsGuest] = createSignal(false);
  const [user, setUser] = createSignal(prompt.user);
  const [domain, setDomain] = createSignal(prompt.domain);
  const [password, setPassword] = createSignal("");
  const [remember, save] = createSignal(false);
  const submit = () =>
    answer(
      guest() ? { anonymous: true } : { user: user(), domain: domain(), password: password(), remember: remember() },
    );
  const named = prompt.needsUser && !prompt.user;
  const text = (id: string, value: () => string, change: (value: string) => void, first = false) => (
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
      <view class="text-body text-muted">{prompt.message}</view>
      {prompt.anonymous && (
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
            {prompt.needsUser && text("rover-ask-username", user, setUser, named)}
            {prompt.needsDomain && text("rover-ask-domain", domain, setDomain)}
            {prompt.needsPassword && (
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
            {prompt.saving && <Checkbox label={t("rover-ask-remember")} checked={remember} onChange={save} />}
          </>
        )
      }
    </Dialog>
  );
}
