import { createEffect, createSignal, onCleanup, untrack } from "@lantharos/adler";
import {
  Button,
  colors,
  Dialog,
  Group,
  Icon,
  IconButton,
  LinkRow,
  openDialog,
  OptionTile,
  Row,
  Section,
  Spinner,
  t,
  Tiles,
} from "@luft/kontur";
import { createTask, run } from "../../shared/bridge";
import { change, read, toggle } from "../../shared/controls";
import { Action, edit } from "../../shared/dialogs";
import { computer } from "../../shared/system";
import type { Firewall } from "../../shared/types";

type Guarded = Firewall["networks"][number];

const audience = { "no-one": "eye-off", "your-devices": "users-round", everyone: "globe" };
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
    <Row icon="globe" label={t("settings-post-public", { network: name })} detail={t("settings-post-public.description")}>
      <Action
        op="classify"
        label={t("settings-post-make-home")}
        data={() => ({ connection, networkType: "home" })}
        done={reload}
      />
    </Row>
  );
}

function Folder() {
  const folder = () => read<string>("post.folder");
  const save = (path: string | null) => {
    if (path !== null) change({ "post.folder": path });
  };
  const { busy, start } = createTask();
  const pick = () => start("postFolder", { title: t("settings-post-choose-folder"), from: folder() }, save);
  return (
    <Row
      label={t("settings-post-folder")}
      detail={() => folder().split("/").filter(Boolean).at(-1) || t("settings-post-folder-default")}
    >
      {() => folder() && <Button label={t("settings-post-folder-downloads")} onClick={() => save("")} />}
      {!computer().preview && <Button label={t("settings-post-folder-change")} busy={busy} onClick={pick} />}
    </Row>
  );
}

export function Post({ network, reload }: { network: () => Guarded | undefined; reload: () => void }) {
  const { preview } = computer();
  const name = t("settings-post-name");
  const rename = () =>
    edit(
      name,
      read("post.name"),
      (value) => change({ "post.name": value }),
      () => true,
    );
  return (
    <>
      <Section title={t("settings-post-visibility")}>
        <Tiles columns={3} narrowest={130}>
          {Object.entries(audience).map(([id, icon]) => {
            const selected = () => visibility() === id;
            return (
              <OptionTile
                label={t("settings-post-visibility-" + id)}
                selected={selected}
                onClick={() => change({ "post.visibility": id })}
              >
                {() => <Icon name={icon} size={26} color={selected() ? colors.accent : colors.muted} />}
              </OptionTile>
            );
          })}
        </Tiles>
        <Group>
          {() => {
            const current = network();
            return (
              visibility() !== "no-one" &&
              current &&
              current.networkType !== "home" && <PublicNetwork network={current} reload={reload} />
            );
          }}
          <LinkRow label={name} value={shownName} onClick={rename} />
          <Folder />
          {toggle("post.copy-text", "settings-post-copy-text")}
          {toggle("post.copy-picture", "settings-post-copy-picture")}
        </Group>
      </Section>
      <Section title={t("settings-post-devices")}>
        <Group>
          {() =>
            devices().map(([id, name]) => (
              <Row icon="monitor-smartphone" label={name}>
                {!preview && (
                  <IconButton
                    icon="x"
                    label={t("settings-post-remove", { device: name })}
                    onClick={() => change({ "post.devices": devices().filter(([other]) => other !== id) })}
                  />
                )}
              </Row>
            ))
          }
          <Row
            icon="plus"
            label={t("settings-post-add-open")}
            disabled={() => preview || visibility() === "no-one"}
            onClick={() => openDialog((close) => <Pair close={close} />)}
          />
          {!preview && (
            <LinkRow
              icon="download"
              label={t("settings-post-localsend-link")}
              detail={t("settings-post-localsend")}
              onClick={() => run("getLocalsend")}
            />
          )}
        </Group>
      </Section>
    </>
  );
}
