import { batch, createSignal } from "@lantharos/adler";
import {
  Button,
  Checkbox,
  Dialog,
  Icon,
  IconButton,
  NavTile,
  PictureTile,
  Section,
  Spinner,
  t,
  TextField,
  Tiles,
} from "@luft/kontur";
import { connect, connecting, forget, nearby, problem, servers, type Server } from "./state.tsx";

/** The kinds of server there are, with an address that shows what each one looks like. */
const kinds = [
  { kind: "smb", label: "rover-connect-kind-smb", icon: "monitor", example: "server/share", schemes: ["smb"] },
  {
    kind: "ssh",
    label: "rover-connect-kind-ssh",
    icon: "terminal",
    example: "name@example.com",
    schemes: ["sftp", "ssh"],
  },
  {
    kind: "web",
    label: "rover-connect-kind-web",
    icon: "globe",
    example: "example.com/files",
    schemes: ["davs", "dav", "webdavs", "webdav", "https", "http"],
  },
  {
    kind: "ftp",
    label: "rover-connect-kind-ftp",
    icon: "folder-open",
    example: "ftp.example.com",
    schemes: ["ftp", "ftps"],
  },
  { kind: "nfs", label: "rover-connect-kind-nfs", icon: "network-server", example: "server/export", schemes: ["nfs"] },
] as const;
type Kind = (typeof kinds)[number]["kind"];
const kindOf = (scheme: string) => kinds.find(({ schemes }) => (schemes as readonly string[]).includes(scheme))?.kind;

function name(uri: string) {
  const [, host, folders] = /^[^:]+:\/\/(?:[^@/]*@)?([^/]+)(.*)$/.exec(uri)!;
  const folder = folders!.split("/").filter(Boolean).at(-1);
  return folder ? t("rover-address-name", { folder: decodeURIComponent(folder), host: host! }) : host!;
}

export function ConnectDialog({ close }: { close: () => void }) {
  const [scheme, setScheme] = createSignal("smb");
  const [address, setAddress] = createSignal("");
  const [keep, setKeep] = createSignal(false);
  const kind = () => kindOf(scheme());
  let picked = false;

  /** Pasting a whole address picks its kind too. */
  function type(text: string) {
    const [, prefix, rest] = /^([a-z][a-z\d+.-]*):\/\/(.*)$/i.exec(text) ?? [];
    batch(() => {
      if (prefix && kindOf(prefix.toLowerCase())) {
        setScheme(prefix.toLowerCase());
        setAddress(rest!);
      } else if (text.startsWith("\\\\")) {
        setScheme("smb");
        setAddress(text.slice(2).replaceAll("\\", "/"));
      } else {
        if (!picked) setScheme(/^[^\s/@]+@/.test(text) ? "sftp" : "smb");
        setAddress(text);
      }
    });
  }
  const pick = (kind: Kind) => {
    picked = true;
    setScheme(kinds.find((choice) => choice.kind === kind)!.schemes[0]);
  };
  const submit = () => {
    const typed = address().trim();
    if (typed) connect(typed.includes("://") ? typed : `${scheme()}://${typed}`, keep());
  };
  const tile = ({ name, uri }: Server, recent: boolean) => (
    <NavTile
      icon="server"
      label={name}
      value={uri}
      disabled={() => !!connecting() && connecting() !== uri}
      trailing={() =>
        connecting() === uri ? (
          <Spinner />
        ) : recent ? (
          <IconButton icon="x" label={t("rover-connect-forget", { address: uri })} onClick={() => forget(uri, false)} />
        ) : (
          <view />
        )
      }
      onClick={() => connect(uri, keep())}
    />
  );
  return (
    <Dialog
      size="medium"
      title={t("rover-connect-title")}
      onClose={close}
      actions={
        <>
          <Button label={t("ui-dialog-cancel")} onClick={close} />
          <Button
            primary
            label={t("rover-connect")}
            busy={() => !!connecting()}
            disabled={() => !address().trim()}
            onClick={submit}
          />
        </>
      }
    >
      <PictureTile<Kind>
        untitled
        label={t("rover-connect-title")}
        current={() => kind()!}
        options={kinds.map(({ kind, label }) => [kind, t(label)] as const)}
        choose={pick}
        picture={(kind) => <Icon name={kinds.find((choice) => choice.kind === kind)!.icon} size={26} />}
      />
      <view class="flex-col gap-2.5">
        <TextField
          autoFocus
          label={t("rover-connect-address")}
          placeholder={() => kinds.find((choice) => choice.kind === kind())!.example}
          value={address}
          onChange={type}
          onSubmit={submit}
        />
        {() => problem() && <view class="text-body text-danger px-4">{problem()}</view>}
        <view class="pl-4">
          <Checkbox label={t("rover-connect-keep")} checked={keep} onChange={setKeep} />
        </view>
      </view>
      {() => {
        const recent = servers()?.[0] ?? [];
        return (
          recent.length > 0 && (
            <Section title={t("rover-connect-recent")}>
              <Tiles>{recent.map((uri) => tile({ name: name(uri), uri }, true))}</Tiles>
            </Section>
          )
        );
      }}
      {() => {
        const found = nearby();
        return (
          !!found?.length && (
            <Section title={t("rover-connect-nearby")}>
              <Tiles>{found.map((server) => tile(server, false))}</Tiles>
            </Section>
          )
        );
      }}
    </Dialog>
  );
}
