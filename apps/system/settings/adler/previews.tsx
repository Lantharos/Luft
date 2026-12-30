import { createMemo, createSignal, feed, textScale } from "@lantharos/adler";
import {
  Button,
  Dialog,
  Icon,
  MenuChevron,
  IconButton,
  Scroll,
  TextField,
  colors,
  t,
  percentPoints,
} from "@luft/porcelain";
import type { FontFamily, Role, Defaults } from "../src/lib/bindings";
import { Action, close, loading, run } from "./connections/common";
import { computer, dialogTrigger, jump, setDialog } from "./sections/shared";
import { pagination } from "./visual/cursors";
import { change, Group, heading, read, row, toggle } from "./controls";

export const textSize = () => Math.round(read<number>("interface.text-scaling-factor") * 100);

export function TextSize() {
  const label = t("settings-appearance-text-size");
  const adjust = (delta: number) =>
    change({ "interface.text-scaling-factor": Math.min(160, Math.max(80, textSize() + delta)) / 100 });
  return (
    <view class="flex-col">
      <view class="items-center justify-center flex-col gap-2 py-8">
        <view class="font-semibold text-center" style={() => ({ fontSize: (68 * textSize()) / 100 / textScale() })}>
          Aa
        </view>
        <view class="text-text text-center" style={() => ({ fontSize: (16 * textSize()) / 100 / textScale() })}>
          {t("settings-fonts-sample")}
        </view>
      </view>
      <Group>
        {row(
          label,
          <view class="items-center gap-2">
            <IconButton
              icon="minus"
              label={t("settings-datetime-decrease", { label })}
              disabled={() => textSize() <= 80}
              onClick={() => adjust(-5)}
            />
            <view class="text-text text-center tabular-nums w-[70px]">{() => percentPoints(textSize())}</view>
            <IconButton
              icon="plus"
              label={t("settings-datetime-increase", { label })}
              disabled={() => textSize() >= 160}
              onClick={() => adjust(5)}
            />
          </view>,
        )}
        {toggle("seeing.high-contrast", "settings-accessibility-high-contrast")}
      </Group>
    </view>
  );
}

const families = feed<FontFamily[] | null>("settings.fonts");
const current = feed<Defaults>("settings.fonts.current");
const roles = ["interface", "monospace"] as const;

function fontDetails(font: FontFamily) {
  setDialog(() => () => (
    <Dialog title={font.name} onClose={close}>
      <view class="text-xl py-3" style={{ fontFamily: font.name }}>
        {t("settings-fonts-sample")}
      </view>
      <view class="flex-col">
        {jump(t("settings-fonts-open", { family: font.name }), () =>
          run("open", { file: font.file, token: null }, close),
        )}
        {roles
          .filter((role) => role === "interface" || font.monospace)
          .map((role) => jump(t("settings-fonts-use-" + role), () => run("use", { role, family: font.name }, close)))}
      </view>
      {font.removable && (
        <view class="justify-end">
          <Action
            primary
            destructive
            label={t("settings-fonts-remove")}
            op="remove"
            data={() => ({ family: font.name })}
            done={close}
          />
        </view>
      )}
    </Dialog>
  ));
}

function browse(role?: Role) {
  setDialog(() => () => {
    const [query, type] = createSignal("");
    const [offset, turn] = createSignal(0);
    const count = 16;
    const matches = createMemo(() => {
      const term = query().trim().toLocaleLowerCase();
      return (
        families()?.filter(
          (font) =>
            (role !== "monospace" || font.monospace || font.name === current()?.monospace) &&
            font.name.toLocaleLowerCase().includes(term),
        ) ?? []
      );
    });
    const pages = () => Math.ceil(matches().length / count);
    const page = () => Math.min(offset(), Math.max(0, pages() - 1));
    return (
      <Dialog size="medium" title={t(role ? "settings-fonts-" + role + "-label" : "settings-fonts-all")} onClose={close}>
        <view class="items-center gap-2">
          <view class="grow w-0">
            <TextField
              autoFocus
              label={t("settings-fonts-search")}
              value={query}
              onChange={(value) => {
                turn(0);
                type(value);
              }}
              leading={<Icon name="search" color={colors.muted} />}
            />
          </view>
          {role && <Button label={t("settings-fonts-default")} onClick={() => run("reset", { role }, close)} />}
        </view>
        <view class="flex-col h-[330px] min-h-0">
          {() =>
            matches().length ? (
              <Scroll>
                {matches()
                  .slice(page() * count, (page() + 1) * count)
                  .map((font) => (
                    <view
                      class="h-[50px] px-3 gap-3 items-center rounded-xl hover:bg-hover"
                      accessibility={{ role: "button", label: font.name }}
                      onClick={() => (role ? run("use", { role, family: font.name }, close) : fontDetails(font))}
                    >
                      <view class="grow min-w-0 truncate text-[17px]" style={{ fontFamily: font.name }}>
                        {font.name}
                      </view>
                      {role ? (
                        () => current()?.[role] === font.name && <Icon name="check" color={colors.accent} />
                      ) : (
                        <>
                          <view class="text-[13px] text-muted">
                            {t("settings-fonts-styles", { count: font.styles })}
                          </view>
                          <Icon name="chevron-right" color={colors.muted} size={15} />
                        </>
                      )}
                    </view>
                  ))}
              </Scroll>
            ) : (
              <view class="p-3 text-sm text-muted">{t("settings-fonts-no-match")}</view>
            )
          }
        </view>
        {pagination(page, pages, turn)}
      </Dialog>
    );
  });
}

export function Fonts() {
  return (
    <>
      {heading("settings-fonts")}
      {() => {
        const data = families();
        if (data === undefined) return loading();
        if (!data) return <view class="text-muted">{t("settings-change-failed")}</view>;
        return (
          <>
            <view class="gap-2 flex-wrap">
              {roles.map((role) => {
                const trigger = dialogTrigger(() => browse(role));
                return (
                  <view
                    class="grow w-0 min-w-[170px] flex-col gap-2 p-4 rounded-[18px] bg-raised hover:bg-hover"
                    accessibility={{ role: "button", label: t("settings-fonts-" + role + "-label") }}
                    onClick={computer().preview ? undefined : trigger.onClick}
                  >
                    <view class="items-center gap-2">
                      <view class="grow text-sm text-muted truncate">{t("settings-fonts-" + role)}</view>
                      {!computer().preview && <MenuChevron side="right" open={trigger.open} size={15} />}
                    </view>
                    <view class="text-xl truncate" style={() => ({ fontFamily: current()?.[role] })}>
                      {() => current()?.[role]}
                    </view>
                  </view>
                );
              })}
            </view>
            {!computer().preview && <Group spaced>{jump(t("settings-fonts-all"), () => browse())}</Group>}
          </>
        );
      }}
    </>
  );
}
