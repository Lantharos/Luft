import { createEffect, createMemo, createSignal, type Accessor } from "@lantharos/adler";
import { Button, Dialog, Icon, Switch, TextField, colors, t } from "@luft/kontur";
import type { Browser, Entry } from "../model.ts";

function Options<T extends string | number>({
  values,
  current,
  choose,
  label,
}: {
  values: readonly T[];
  current: Accessor<T>;
  choose: (value: T) => void;
  label: (value: T) => string;
}) {
  return (
    <view class="items-center grow min-w-0 rounded-row p-1 bg-recess">
      {values.map((value) => (
        <view
          class="items-center justify-center grow min-w-0 px-1 h-8 rounded-small hover:bg-hover"
          style={() => ({ background: current() === value ? colors.pressed : undefined })}
          accessibility={() => ({ role: "button", label: label(value), checked: current() === value })}
          onClick={() => choose(value)}
        >
          <view class="text-caption font-medium truncate">{label(value)}</view>
        </view>
      ))}
    </view>
  );
}

export function RenameMany({ app, entries }: { app: Browser; entries: Entry[] }) {
  const modes = ["replace", "number", "case"] as const;
  const cases = ["lower", "upper", "title", "sentence"] as const;
  const [mode, setMode] = createSignal<(typeof modes)[number]>("replace");
  const [casing, setCasing] = createSignal<(typeof cases)[number]>("title");
  const [find, setFind] = createSignal("");
  const [replacement, setReplacement] = createSignal("");
  const [matchCase, setMatchCase] = createSignal(false);
  const [base, setBase] = createSignal("");
  const [start, setStart] = createSignal("1");
  const [digits, setDigits] = createSignal(2);
  const [scroll, setScroll] = createSignal(0);
  const transform = createMemo(() => {
    if (mode() === "replace") {
      const text = find();
      if (!text) return (stem: string) => stem;
      const pattern = new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), matchCase() ? "g" : "gi");
      const replace = replacement();
      return (stem: string) => stem.replace(pattern, () => replace);
    }
    if (mode() === "number") {
      const first = Number(start());
      const prefix = base().trimEnd();
      const width = digits();
      return (_stem: string, index: number) =>
        (prefix ? prefix + " " : "") + String(first + index).padStart(width, "0");
    }
    const style = casing();
    return (stem: string) => {
      if (style === "upper") return stem.toLocaleUpperCase();
      const lower = stem.toLocaleLowerCase();
      if (style === "lower") return lower;
      if (style === "sentence") return lower.charAt(0).toLocaleUpperCase() + lower.slice(1);
      return lower.replace(/(^|[\s_.-])(\p{L})/gu, (_, space, character) => space + character.toLocaleUpperCase());
    };
  });
  const selected = new Set(entries.map((entry) => entry.uri));
  const taken = createMemo(
    () =>
      new Set(
        app
          .folder()
          ?.entries.filter((entry) => !selected.has(entry.uri))
          .map((entry) => entry.name),
      ),
  );
  const stems = entries.map((entry) => {
    const dot = entry.directory ? -1 : entry.name.lastIndexOf(".");
    return {
      entry,
      stem: dot <= 0 ? entry.name : entry.name.slice(0, dot),
      extension: dot <= 0 ? "" : entry.name.slice(dot),
    };
  });
  const preview = createMemo(() => {
    const change = transform();
    const counts = new Map<string, number>();
    const next = stems.map(({ entry, stem, extension }, i) => {
      const name = change(stem, i) + extension;
      counts.set(name, (counts.get(name) ?? 0) + 1);
      return { entry, name };
    });
    const existing = taken();
    return next.map(({ entry, name }) => {
      const problem =
        !name.trim() || name === "." || name === ".."
          ? "empty"
          : name.includes("/")
            ? "slash"
            : counts.get(name)! > 1
              ? "repeated"
              : existing.has(name)
                ? "taken"
                : null;
      return { entry, name, problem };
    });
  });
  const changed = createMemo(() => preview().filter((row) => row.entry.name !== row.name));
  const conflict = createMemo(() => preview().findIndex((row) => !!row.problem));
  const invalid = () => !changed().length || conflict() >= 0 || (mode() === "number" && !/^\d{1,9}$/.test(start()));
  const submit = () => {
    if (!invalid()) app.execute({ action: "renameMany", entries: changed().map((row) => [row.entry.uri, row.name]) });
  };
  const line = 34;
  const height = Math.min(entries.length, 6) * line;
  createEffect(() => {
    const index = conflict();
    if (index >= 0)
      setScroll((current) => Math.max(0, Math.min(index * line, Math.max(current, (index + 1) * line - height))));
  });
  const first = createMemo(() => Math.floor(scroll() / line));
  const visible = createMemo(() => preview().slice(first(), first() + 7));
  return (
    <Dialog
      title={t("rover-rename-title", { count: entries.length })}
      onClose={app.close}
      actions={
        <>
          <Button label={t("ui-dialog-cancel")} onClick={app.close} />
          {() => (
            <Button
              label={
                changed().length
                  ? t("rover-rename-confirm-count", { count: changed().length })
                  : t("rover-rename-confirm")
              }
              primary
              onClick={submit}
              disabled={invalid}
            />
          )}
        </>
      }
    >
      <view class="items-center">
        <Options values={modes} current={mode} choose={setMode} label={(value) => t("rover-rename-mode-" + value)} />
      </view>
      {() =>
        mode() === "replace" ? (
          <>
            <view class="items-center gap-2">
              <view class="w-0 grow">
                <TextField
                  label={t("rover-rename-find")}
                  placeholder={t("rover-rename-find")}
                  value={find}
                  onChange={setFind}
                  autoFocus
                  onSubmit={submit}
                />
              </view>
              <view class="w-0 grow">
                <TextField
                  label={t("rover-rename-replacement")}
                  placeholder={t("rover-rename-replacement")}
                  value={replacement}
                  onChange={setReplacement}
                  onSubmit={submit}
                />
              </view>
            </view>
            <view class="items-center gap-3">
              <Switch label={t("rover-rename-match-case")} checked={matchCase} onChange={setMatchCase} />
              <view class="text-body">{t("rover-rename-match-case")}</view>
            </view>
          </>
        ) : mode() === "number" ? (
          <>
            <view class="items-center gap-2">
              <view class="w-0 grow">
                <TextField
                  label={t("rover-rename-base")}
                  placeholder={t("rover-rename-base-placeholder")}
                  value={base}
                  onChange={setBase}
                  autoFocus
                  onSubmit={submit}
                />
              </view>
              <view class="text-body text-muted">{t("rover-rename-start")}</view>
              <view class="w-[70px]">
                <TextField label={t("rover-rename-start")} value={start} onChange={setStart} onSubmit={submit} />
              </view>
            </view>
            <view class="items-center gap-3">
              <view class="text-body">{t("rover-rename-digits")}</view>
              <Options
                values={[1, 2, 3, 4]}
                current={digits}
                choose={setDigits}
                label={(value) => String(value).padStart(value, "0")}
              />
            </view>
          </>
        ) : (
          <view class="items-center">
            <Options
              values={cases}
              current={casing}
              choose={setCasing}
              label={(value) => t("rover-rename-case-" + value)}
            />
          </view>
        )
      }
      <view
        class="relative overflow-hidden flex-col"
        style={{ height }}
        smoothScroll
        onScroll={(dy) => setScroll((pos) => Math.max(0, Math.min(entries.length * line - height, pos + dy)))}
      >
        {() =>
          visible().map(({ entry, name, problem }, i) => (
            <view
              class="absolute w-full items-center gap-2"
              style={() => ({ height: line, settle: "follow", y: (first() + i) * line - scroll() })}
            >
              <view class="text-body text-muted truncate-middle grow min-w-0 w-0">{entry.name}</view>
              <Icon name="go-next" size={13} color={colors.muted} />
              <view
                class="text-body truncate grow min-w-0 w-0"
                style={{ color: problem ? { dark: "#ff9785", light: "#aa3b2c" } : colors.text }}
              >
                {problem ? t("rover-rename-problem-" + problem) : name}
              </view>
            </view>
          ))
        }
      </view>
    </Dialog>
  );
}
