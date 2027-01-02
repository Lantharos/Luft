import { createEffect, createSignal, onCleanup, untrack } from "@lantharos/adler";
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
import { createTask, run } from "../../shared/bridge";
import { change, read, toggleTile } from "../../shared/controls";
import { Action, edit } from "../../shared/dialogs";
import { Managed } from "../../shared/managed";
import { computer } from "../../shared/system";
import { policy } from "../../shell/visibility";
import type { Firewall } from "../types";

type Guarded = Firewall["networks"][number];

const audience = { "no-one": "eye-off", "your-devices": "users-round", everyone: "globe" } as const;
const visibility = () => read<string>("post.visibility");
const devices = () => read<[id: string, name: string][]>("post.devices");
const shownName = () => read<string>("post.name") || computer().name;

function Pair({ close }: { close: () => void }) {
  const known = new Set(devices().map(([id]) => id));
  const [name, setName] = createSignal(untrack(shownName));
  const [pin, show] = createSignal("");
  const [error, fail] = createSignal("");
  run<{ alias: string }>("postState", undefined, ({ alias }) => setName(alias), undefined, fail);
  run<string>("startPairing", undefined, show, undefined, fail);
  onCleanup(() => run("stopPairing", undefined, undefined, undefined, () => {}));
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
            <view class="text-body text-danger">{error()}</view>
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

function PublicNetwork({ network: { name, connection }, reload }: { network: Guarded; reload: () => void }) {
  return (
    <NavTile
      icon="globe"
      label={t("settings-post-public", { network: name })}
      detail={t("settings-post-public.description")}
      trailing={
        <Action
          op="classify"
          label={t("settings-post-make-home")}
          data={() => ({ connection, networkType: "home" })}
          done={reload}
        />
      }
    />
  );
}

function Folder() {
  const folder = () => read<string>("post.folder");
  const save = (path: string | null) => {
    if (path !== null) change({ "post.folder": path });
  };
  const { busy, start } = createTask();
  const pick = () => start("postFolder", { title: t("settings-post-choose-folder"), from: folder() }, save);
  const shown = () => folder().split("/").filter(Boolean).at(-1) || t("settings-post-folder-default");
  return () => (
    <NavTile
      icon="folder"
      label={t("settings-post-folder")}
      value={shown}
      disabled={busy}
      trailing={
        folder() && (
          <IconButton icon="rotate-ccw" label={t("settings-post-folder-downloads")} onClick={() => save("")} />
        )
      }
      onClick={computer().preview ? undefined : pick}
    />
  );
}

export function Post({ network, reload }: { network: () => Guarded | undefined; reload: () => void }) {
  const { preview } = computer();
  const name = t("settings-post-name");
  const managed = () => policy()!["nearby-sharing"]["visible-to"] !== null;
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
          options={Object.keys(audience).map((id) => [id, t("settings-post-visibility-" + id)] as const)}
          onChange={(id) => change({ "post.visibility": id })}
          picture={(id, selected) => (
            <Icon
              name={audience[id as keyof typeof audience]}
              size={28}
              color={() => (selected() ? colors.accent : colors.text)}
            />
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
            onClick={() => run("getLocalsend")}
          />
        )}
      </Section>
    </>
  );
}
