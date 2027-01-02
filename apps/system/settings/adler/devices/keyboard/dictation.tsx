import { createMemo } from "@lantharos/adler";
import { apps, feed } from "@lantharos/adler/shell";
import {
  bytes,
  colors,
  ConfirmDialog,
  Dialog,
  Empty,
  Group,
  Icon,
  Meter,
  NavTile,
  openDialog,
  PictureTile,
  Row,
  Section,
  Sections,
  SelectTile,
  Spread,
  t,
  Tiles,
  showMessage,
  type IconName,
} from "@lantharos/kontur";
import { appLeading } from "../../system/apps/choose";
import { change, read, toggleTile } from "../../shared/controls";
import { Action } from "../../shared/dialogs";
import { computer } from "../../shared/system";
import type { Model, Overview } from "./types";
import { assign, collision, dictate, editable, keys, replace, shown } from "./bindings";
import { record } from "./shortcuts";

const PRESSES: Record<string, IconName> = { search: "search", app: "app-window", nothing: "x" };
const HOLD = "<Super><Alt>";
const engines = { whisper: "Whisper", parakeet: "Parakeet" };
const info = feed<Overview | null>("settings.dictation");
const report = (error: string) => showMessage(t("settings-change-failed"), error);

function progress({ download, installed, usage, size }: Model) {
  const say = (id: string, values: Record<string, string>) => t("settings-dictation-model-" + id, values);
  if (download?.problem) return say("failed", { reason: download.problem });
  if (download) return say("downloading", { received: bytes(download.received), total: bytes(download.total) });
  if (installed) return say("installed", { size: bytes(usage) });
  if (usage) return say("partial", { received: bytes(usage), total: bytes(size) });
  return say("size", { size: bytes(size) });
}

function ModelRow({ model }: { model: Model }) {
  const { id, name, download, installed, usage } = model;
  const act = (op: string, label: string) => (
    <Action op={op} data={() => id} label={t("settings-dictation-model-" + label)} />
  );
  const running = download && !download.problem;
  return (
    <Row label={name} detail={progress(model)}>
      {running && download.total > 0 && (
        <view class="w-24 shrink-0 items-center">
          <Meter label={name} fraction={() => download.received / download.total} />
        </view>
      )}
      {!computer().preview && (
        <>
          {!installed && !running && act("install", download ? "retry" : usage ? "resume" : "download")}
          {download ? act("cancel", "cancel") : usage > 0 && act("remove", "remove")}
        </>
      )}
    </Row>
  );
}

function models() {
  openDialog((close) => (
    <Dialog title={t("settings-dictation-models")} size="large" onClose={close}>
      {() => {
        const data = info();
        if (!data) return <Empty icon="mic" title={t("settings-dictation-not-installed")} />;
        const listed = data.models.filter(({ engine, usage, download }) => data.engines.includes(engine) || usage > 0 || download);
        return (
          <Sections>
            <Group>
              {listed.map((model) => (
                <ModelRow model={model} />
              ))}
            </Group>
            <Section title={t("settings-dictation-credits")}>
              <Group>
                {data.models.map(({ name, credit, licence, homepage }) => (
                  <Row label={name} detail={t("settings-dictation-credit", { credit, licence })}>
                    {!computer().preview && (
                      <Action
                        op="homepage"
                        data={() => ({ url: homepage, token: null })}
                        label={t("settings-dictation-learn-more")}
                      />
                    )}
                  </Row>
                ))}
              </Group>
            </Section>
          </Sections>
        );
      }}
    </Dialog>
  ));
}

function hold() {
  const item = dictate()!;
  const other = collision(HOLD, item);
  const save = (done: () => void) => replace(HOLD, other, (fail) => assign(item, [HOLD], done, fail), report);
  if (!other) return save(() => {});
  openDialog((close) => (
    <ConfirmDialog
      title={keys(HOLD)}
      detail={t("settings-shortcuts-record-taken", { name: other.name })}
      confirm={t("settings-shortcuts-replace")}
      destructive={false}
      disabled={!editable(other)}
      onConfirm={() => save(close)}
      onClose={close}
    />
  ));
}

function Shortcut() {
  return () => {
    const item = dictate();
    if (!item) return;
    const [current] = item.values;
    const own = !!current && current !== HOLD;
    return (
      <SelectTile
        icon="keyboard"
        label={t("settings-dictation-shortcut")}
        value={() => (own ? "own" : current ? "hold" : "off")}
        options={[
          ["hold", keys(HOLD)],
          ...(own ? [["own", shown(item.values)] as const] : []),
          ["another", t("settings-dictation-shortcut-another")],
          ["off", t("settings-dictation-shortcut-off")],
        ]}
        onChange={(choice) => {
          if (choice === "hold") hold();
          else if (choice === "another") record(item);
          else assign(item, [], () => {});
        }}
      />
    );
  };
}

export function Copilot() {
  const present = () => feed<boolean>("settings.copilot")() || read<boolean>("copilot.seen");
  const launchable = () =>
    apps()
      .filter((app) => app.launchable)
      .map(({ id, name }) => [id + ".desktop", name] as const);
  return () =>
    present() && (
      <Section title={t("settings-keyboard-copilot")}>
        {() => (
          <Spread share={0.62}>
            <PictureTile
              label={t("settings-keyboard-copilot-press")}
              value={() => read<string>("copilot.press")}
              options={[
                ["search", t("settings-keyboard-copilot-open-gust")],
                ["app", t("settings-keyboard-copilot-open-app")],
                ["nothing", t("settings-keyboard-copilot-nothing")],
              ]}
              onChange={(press) => change({ "copilot.press": press })}
              picture={(press, selected) =>
                press === "app" && read("copilot.app") ? (
                  appLeading(read<string>("copilot.app"), 34)
                ) : (
                  <Icon name={PRESSES[press]!} size={28} color={() => (selected() ? colors.accent : colors.text)} />
                )
              }
            />
            {read("copilot.press") === "app" && (
              <SelectTile
                icon="app-window"
                label={t("settings-keyboard-copilot-app")}
                value={() => read<string>("copilot.app")}
                options={launchable()}
                leading={appLeading}
                onChange={(id) => change({ "copilot.app": id })}
              />
            )}
            {toggleTile("copilot.hold", "settings-keyboard-copilot-hold", "mic", {
              tall: read("copilot.press") !== "app",
            })}
          </Spread>
        )}
      </Section>
    );
}

export function Dictation() {
  return () => {
    const data = info();
    if (data === undefined) return;
    if (!data) return <Empty icon="mic" title={t("settings-dictation-not-installed")} />;
    const language = () => data.languages.find(({ code }) => code === read("dictation.language")) ?? data.language;
    const model = createMemo(() => {
      const engine = data.engines.find((id) => id === read("dictation.engine")) ?? language().engine;
      return data.models.find((model) => model.engine === engine);
    });
    const missing = () => {
      const used = model();
      return (
        used &&
        !used.installed && (
          <Group>
            <ModelRow model={used} />
          </Group>
        )
      );
    };
    const name = () => model()?.name ?? t("settings-dictation-language-unavailable", { language: language().name });
    return (
      <view class="flex-col gap-2">
        {missing}
        <Tiles fill>
          {toggleTile("dictation.enabled", "settings-dictation-title", "mic")}
          {dictate() && <Shortcut />}
          <SelectTile
            icon="languages"
            label={t("settings-dictation-language")}
            value={() => read<string>("dictation.language")}
            options={[
              ["", t("settings-dictation-language-automatic-current", { language: data.language.name })],
              ...data.languages
                .filter(({ engine }) => data.engines.includes(engine))
                .map(({ code, name }) => [code, name] as const),
            ]}
            onChange={(language) => change({ "dictation.language": language })}
          />
          {data.engines.length > 1 && (
            <SelectTile
              icon="cpu"
              label={t("settings-dictation-engine")}
              value={() => read<string>("dictation.engine")}
              options={[
                ["automatic", t("settings-dictation-engine-automatic")],
                ...data.engines.map((id) => [id, engines[id]] as const),
              ]}
              onChange={(engine) => change({ "dictation.engine": engine })}
            />
          )}
          <NavTile icon="package" label={t("settings-dictation-models")} value={name} onClick={models} />
        </Tiles>
      </view>
    );
  };
}
