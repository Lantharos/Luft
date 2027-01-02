import { createMemo } from "@lantharos/adler";
import { apps } from "@lantharos/adler/shell";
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
} from "@lantharos/kontur";
import {
  cancelSpeechModel,
  computer,
  copilotKey,
  dictation,
  installSpeechModel,
  openModelPage,
  removeSpeechModel,
  type Model,
} from "../../commands";
import { toggleTile } from "../../shared/controls";
import { Action } from "../../shared/dialogs";
import { change, read } from "../../shared/settings";
import { appLeading } from "../../system/apps/choose";
import { collision, dictate, editable, keys, replace, shown } from "./bindings";
import { record } from "./shortcuts";

const PRESSES = { search: "search", app: "app-window", nothing: "x" } as const;
const HOLD = "<Super><Alt>";
const engines = { whisper: "Whisper", parakeet: "Parakeet" };

function progress({ download, installed, usage, size }: Model) {
  if (download?.problem) return t("settings-dictation-model-failed", { reason: download.problem });
  if (download)
    return t("settings-dictation-model-downloading", {
      received: bytes(download.received),
      total: bytes(download.total),
    });
  if (installed) return t("settings-dictation-model-installed", { size: bytes(usage) });
  if (usage) return t("settings-dictation-model-partial", { received: bytes(usage), total: bytes(size) });
  return t("settings-dictation-model-size", { size: bytes(size) });
}

function ModelRow({ model }: { model: Model }) {
  const { id, name, download, installed, usage } = model;
  const act = (
    change: (model: string) => Promise<void>,
    label: "retry" | "resume" | "download" | "cancel" | "remove",
  ) => <Action label={t(`settings-dictation-model-${label}`)} onClick={() => change(id)} />;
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
          {!installed && !running && act(installSpeechModel, download ? "retry" : usage ? "resume" : "download")}
          {download ? act(cancelSpeechModel, "cancel") : usage > 0 && act(removeSpeechModel, "remove")}
        </>
      )}
    </Row>
  );
}

function models() {
  openDialog((close) => (
    <Dialog title={t("settings-dictation-models")} size="large" onClose={close}>
      {() => {
        const data = dictation();
        if (!data) return <Empty icon="mic" title={t("settings-dictation-not-installed")} />;
        const listed = data.models.filter(
          ({ engine, usage, download }) => data.engines.includes(engine) || usage > 0 || download,
        );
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
                      <Action label={t("settings-dictation-learn-more")} onClick={() => openModelPage(homepage)} />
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
  const save = () => replace(HOLD, other, () => item.assign([HOLD]));
  if (!other) return void save();
  openDialog((close) => (
    <ConfirmDialog
      title={keys(HOLD)}
      detail={t("settings-shortcuts-record-taken", { name: other.name })}
      confirm={t("settings-shortcuts-replace")}
      destructive={false}
      disabled={!editable(other)}
      onConfirm={save}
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
          else void item.assign([]);
        }}
      />
    );
  };
}

export function Copilot() {
  const present = () => copilotKey() || read("copilot.seen");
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
              value={() => read("copilot.press") as keyof typeof PRESSES}
              options={[
                ["search", t("settings-keyboard-copilot-open-gust")],
                ["app", t("settings-keyboard-copilot-open-app")],
                ["nothing", t("settings-keyboard-copilot-nothing")],
              ]}
              onChange={(press) => change({ "copilot.press": press })}
              picture={(press, selected) =>
                press === "app" && read("copilot.app") ? (
                  appLeading(read("copilot.app"), 34)
                ) : (
                  <Icon name={PRESSES[press]} size={28} color={() => (selected() ? colors.accent : colors.text)} />
                )
              }
            />
            {read("copilot.press") === "app" && (
              <SelectTile
                icon="app-window"
                label={t("settings-keyboard-copilot-app")}
                value={() => read("copilot.app")}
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
    const data = dictation();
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
            value={() => read("dictation.language")}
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
              value={() => read("dictation.engine")}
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
