import {
  chooseFolder,
  createEffect,
  createResource,
  createSignal,
  createTask,
  onCleanup,
  open,
  untrack,
} from "@lantharos/adler";
import {
  Button,
  colors,
  Dialog,
  Group,
  Icon,
  IconButton,
  NavTile,
  openDialog,
  PictureTile,
  Row,
  Section,
  Spinner,
  t,
  Tiles,
} from "@lantharos/kontur";
import {
  classifyNetwork,
  computer,
  policy,
  readPostName,
  startPostPairing,
  stopPostPairing,
  type GuardedNetwork,
} from "../../commands";
import { toggleTile } from "../../shared/controls";
import { Action, edit } from "../../shared/dialogs";
import { Managed } from "../../shared/managed";
import { change, read } from "../../shared/settings";

const audience = { "no-one": "eye-off", "your-devices": "users-round", everyone: "globe" } as const;
const audiences = ["no-one", "your-devices", "everyone"] as const;
const visibility = () => read("post.visibility");
const devices = () => read("post.devices");
const shownName = () => read("post.name") || computer().name;

function Pair({ close }: { close: () => void }) {
  const known = new Set(devices().map(([id]) => id));
  const [name, setName] = createSignal(untrack(shownName));
  const pin = createResource(() => true, startPostPairing);
  const { error } = pin;
  void readPostName().then(setName);
  onCleanup(() => void stopPostPairing());
  createEffect(() => {
    if (devices().some(([id]) => !known.has(id))) untrack(close);
  });
  return (
    <Dialog
      title={t("settings-post-pair")}
      onClose={close}
      actions={<Button label={t("ui-dialog-cancel")} onClick={close} />}
    >
      <view class="text-body text-muted">{() => t("settings-post-pair.description", { name: name() })}</view>
      <view class="flex-col items-center justify-center gap-2 h-20">
        {() =>
          error() ? (
            <view class="text-body text-danger">{error()!.message}</view>
          ) : (
            <>
              {pin() && <view class="text-page font-semibold tabular-nums">{pin()}</view>}
              <view class="gap-2 items-center text-caption text-muted">
                <Spinner />
                {pin() && t("settings-post-pair-waiting")}
              </view>
            </>
          )
        }
      </view>
    </Dialog>
  );
}

function PublicNetwork({ network: { name, connection }, reload }: { network: GuardedNetwork; reload: () => void }) {
  return (
    <NavTile
      icon="globe"
      label={t("settings-post-public", { network: name })}
      detail={t("settings-post-public.description")}
      trailing={
        <Action
          label={t("settings-post-make-home")}
          onClick={() => classifyNetwork({ connection, networkType: "home" }).then(reload)}
        />
      }
    />
  );
}

function Folder() {
  const folder = () => read("post.folder");
  const save = (path: string) => change({ "post.folder": path });
  const picking = createTask(async () => {
    const path = await chooseFolder({ title: t("settings-post-choose-folder"), folder: folder() || undefined });
    if (path !== null) save(path);
  });
  const shown = () => folder().split("/").filter(Boolean).at(-1) || t("settings-post-folder-default");
  return () => (
    <NavTile
      icon="folder"
      label={t("settings-post-folder")}
      value={shown}
      disabled={picking.busy}
      trailing={
        folder() && (
          <IconButton icon="rotate-ccw" label={t("settings-post-folder-downloads")} onClick={() => save("")} />
        )
      }
      onClick={computer().preview ? undefined : () => void picking.run()}
    />
  );
}

export function Post({ network, reload }: { network: () => GuardedNetwork | undefined; reload: () => void }) {
  const { preview } = computer();
  const name = t("settings-post-name");
  const managed = () => policy()["nearby-sharing"]["visible-to"] !== null;
  const rename = () =>
    edit(
      name,
      read("post.name"),
      (value) => change({ "post.name": value }),
      () => true,
    );
  return (
    <>
      <Section title={t("settings-post-visibility")} action={() => managed() && <Managed />}>
        <PictureTile
          untitled
          label={t("settings-post-visibility")}
          disabled={managed}
          value={visibility}
          options={audiences.map((id) => [id, t(`settings-post-visibility-${id}`)] as const)}
          onChange={(id) => change({ "post.visibility": id })}
          picture={(id, selected) => (
            <Icon name={audience[id]} size={28} color={() => (selected() ? colors.accent : colors.text)} />
          )}
        />
        {() => {
          const current = network();
          return (
            visibility() !== "no-one" &&
            current &&
            current.networkType !== "home" && <PublicNetwork network={current} reload={reload} />
          );
        }}
        <Tiles>
          <NavTile icon="pencil" label={name} value={shownName} onClick={rename} />
          <Folder />
          {toggleTile("post.copy-text", "settings-post-copy-text", "type")}
          {toggleTile("post.copy-picture", "settings-post-copy-picture", "image")}
        </Tiles>
      </Section>
      <Section
        title={t("settings-post-devices")}
        action={() =>
          !preview &&
          visibility() !== "no-one" && (
            <Button
              icon="plus"
              label={t("settings-post-add-open")}
              onClick={() => openDialog((close) => <Pair close={close} />)}
            />
          )
        }
      >
        {() =>
          devices().length > 0 && (
            <Group>
              {devices().map(([id, name]) => (
                <Row icon="monitor-smartphone" label={name}>
                  {!preview && (
                    <IconButton
                      icon="x"
                      label={t("settings-post-remove", { device: name })}
                      onClick={() => change({ "post.devices": devices().filter(([other]) => other !== id) })}
                    />
                  )}
                </Row>
              ))}
            </Group>
          )
        }
        {!preview && (
          <NavTile
            icon="download"
            label={t("settings-post-localsend-link")}
            detail={t("settings-post-localsend")}
            onClick={() => open("https://localsend.org")}
          />
        )}
      </Section>
    </>
  );
}
