import { allowedPath } from "../visibility";
import { onSection } from "../launch";
import { apps, feed } from "@lantharos/adler";
import { Button, Dialog, t, colors } from "@luft/porcelain";
import type { Model, Overview } from "../../src/lib/bindings";
import { Group, heading, change, read, segment, toggle } from "../controls";
import { computer, jump, navigation, picker, setDialog } from "../sections/shared";
import { Action, close, scroll, message } from "../connections/common";
import { dictate, shown, assign, keys, collision, replace, editable } from "./bindings";
import { record, shortcuts } from "./shortcuts";

const info = feed<Overview | null>("settings.dictation");
const hasCopilot = () => feed<boolean>("settings.copilot")() || read<boolean>("copilot.seen");
const engineName = { whisper: "Whisper", parakeet: "Parakeet" };
const size = (n: number) => (n >= 1073741824 ? (n / 1073741824).toFixed(1) + " GiB" : Math.ceil(n / 1048576) + " MiB");
function description(m: Model) {
  if (m.download?.problem) return t("settings-dictation-model-failed", { reason: m.download.problem });
  if (m.download)
    return t("settings-dictation-model-downloading", {
      received: size(m.download.received),
      total: size(m.download.total),
    });
  if (m.installed) return t("settings-dictation-model-installed", { size: size(m.usage) });
  if (m.usage) return t("settings-dictation-model-partial", { received: size(m.usage), total: size(m.size) });
  return t("settings-dictation-model-size", { size: size(m.size) });
}
function model(m: Model) {
  const download = m.download;
  const name = () => m.id;
  return (
    <view class="flex-col gap-2 py-2 shrink-0">
      <view class="items-center gap-2">
        <view class="grow min-w-0 flex-col gap-1">
          <view class="truncate font-semibold">{m.name}</view>
          <view class="text-sm text-muted">{description(m)}</view>
        </view>
        {!computer().preview && (
          <>
            {!m.installed && (!download || download.problem) && (
              <Action
                op="install"
                data={name}
                label={t("settings-dictation-model-" + (download?.problem ? "retry" : m.usage ? "resume" : "download"))}
              />
            )}
            {download ? (
              <Action op="cancel" data={name} label={t("settings-dictation-model-cancel")} />
            ) : (
              m.usage > 0 && <Action op="remove" data={name} label={t("settings-dictation-model-remove")} />
            )}
          </>
        )}
      </view>
      {download && !download.problem && download.total > 0 && (
        <view class="h-1.5 bg-recess rounded-full">
          <view
            class="rounded-full"
            style={{
              background: colors.accent,
              width: `${Math.min(100, (100 * download.received) / download.total)}%`,
            }}
          />
        </view>
      )}
    </view>
  );
}
function models() {
  setDialog(() => () => (
    <Dialog title={t("settings-dictation-models")} width={570} onClose={close}>
      {scroll(() => {
        const data = info();
        if (!data) return <view>{t("settings-dictation-not-installed")}</view>;
        return (
          <>
            {data.models.filter((m) => data.engines.includes(m.engine) || m.usage > 0 || m.download).map(model)}
            {heading("settings-dictation-credits")}
            {data.models.map((m) => (
              <view class="items-center gap-2">
                <view class="grow min-w-0 text-sm text-muted">
                  {t("settings-dictation-credit", { credit: m.credit, licence: m.licence })}
                </view>
                {!computer().preview && (
                  <Action
                    op="homepage"
                    data={() => ({ url: m.homepage, token: null })}
                    label={t("settings-dictation-learn-more")}
                  />
                )}
              </view>
            ))}
          </>
        );
      })}
    </Dialog>
  ));
}
function dictationKeys() {
  const item = dictate();
  if (!item) return;
  const chord = "<Super><Alt>";
  const other = collision(chord, item);
  const save = () =>
    replace(
      chord,
      other,
      (fail) => assign(item, [chord], close, fail),
      (error) => message(t("settings-change-failed"), error),
    );
  setDialog(() => () => (
    <Dialog title={t("settings-dictation-shortcut")} onClose={close}>
      {navigation(keys(chord), "keyboard", () =>
        other
          ? setDialog(() => () => (
              <Dialog
                title={keys(chord)}
                onClose={dictationKeys}
                actions={
                  <Button primary label={t("settings-shortcuts-replace")} disabled={!editable(other)} onClick={save} />
                }
              >
                <view>{t("settings-shortcuts-record-taken", { name: other.name })}</view>
              </Dialog>
            ))
          : save(),
      )}
      {navigation(t("settings-dictation-shortcut-another"), "keyboard", () => record(item, close))}
      {navigation(t("settings-dictation-shortcut-off"), "mic-off", () => assign(item, [], close))}
    </Dialog>
  ));
}
function copilot() {
  return (
    <>
      {heading("settings-keyboard-copilot")}
      <Group>
        {segment(
          "settings-keyboard-copilot-press",
          () => read("copilot.press"),
          [
            ["search", "settings-keyboard-copilot-open-gust"],
            ["app", "settings-keyboard-copilot-open-app"],
            ["nothing", "settings-keyboard-copilot-nothing"],
          ],
          (press) => change({ "copilot.press": press }),
        )}
        {() =>
          read("copilot.press") === "app" &&
          picker(
            t("settings-keyboard-copilot-app"),
            apps()
              .filter((a) => a.launchable)
              .map((a) => ({ id: a.id + ".desktop", label: a.name })),
            () => read<string>("copilot.app"),
            (id) => change({ "copilot.app": id }),
          )
        }
        {toggle("copilot.hold", "settings-keyboard-copilot-hold")}
      </Group>
    </>
  );
}
export const keyboardVisible = (page: "shortcuts" | "dictation") => allowedPath("input/" + page);

export function KeyboardTools() {
  if (keyboardVisible("shortcuts")) onSection("input/shortcuts", shortcuts);
  return (
    <>
      {keyboardVisible("shortcuts") && <Group>{jump(t("settings-shortcuts-title"), shortcuts)}</Group>}
      {keyboardVisible("dictation") && (
        <Group spaced>
          {() => {
            const data = info();
            if (data === undefined) return;
            if (!data)
              return (
                <view class="items-center justify-between py-3 gap-3">
                  <view class="text-[15px] font-medium">{t("settings-dictation-title")}</view>
                  <view class="text-sm text-muted">{t("settings-dictation-not-installed")}</view>
                </view>
              );
            const options = [
              { id: "", label: t("settings-dictation-language-automatic-current", { language: data.language.name }) },
              ...data.languages
                .filter((l) => data.engines.includes(l.engine))
                .map((l) => ({ id: l.code, label: l.name })),
            ];
            return (
              <>
                {toggle("dictation.enabled", "settings-dictation-title")}
                {() => {
                  const binding = dictate();
                  return binding && jump(t("settings-dictation-shortcut"), dictationKeys, shown(binding.values));
                }}
                {picker(
                  t("settings-dictation-language"),
                  options,
                  () => read<string>("dictation.language"),
                  (language) => change({ "dictation.language": language }),
                )}
                {data.engines.length > 1 &&
                  segment(
                    "settings-dictation-engine",
                    () => read("dictation.engine"),
                    [
                      ["automatic", "settings-dictation-engine-automatic"],
                      ...data.engines.map((id): [string, string] => [id, engineName[id]]),
                    ],
                    (engine) => change({ "dictation.engine": engine }),
                  )}
                {jump(t("settings-dictation-models"), models, () => {
                  const language = data.languages.find((l) => l.code === read("dictation.language")) ?? data.language;
                  const engine = data.engines.find((e) => e === read("dictation.engine")) ?? language.engine;
                  const m = data.models.find((m) => m.engine === engine);
                  return m ? m.name : t("settings-dictation-language-unavailable", { language: language.name });
                })}
              </>
            );
          }}
        </Group>
      )}
      {() => hasCopilot() && copilot()}
    </>
  );
}
