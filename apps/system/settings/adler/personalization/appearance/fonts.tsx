import { feed } from "@lantharos/adler/shell";
import {
  Dialog,
  Group,
  LinkRow,
  Loading,
  NavTile,
  openDialog,
  PickerDialog,
  Section,
  t,
  Tiles,
} from "@lantharos/kontur";
import { run } from "../../shared/bridge";
import { Action } from "../../shared/dialogs";
import { computer } from "../../shared/system";
import type { Defaults, FontFamily, Role } from "./types";

const families = feed<FontFamily[] | null>("settings.fonts");
const current = feed<Defaults>("settings.fonts.current");
const roles = ["interface", "monospace"] as const;
const samples = { interface: "Aa", monospace: "{ }" };

const inItself = (name: string) => <view style={{ fontFamily: name }}>{name}</view>;

function details(font: FontFamily) {
  openDialog((close) => (
    <Dialog
      title={font.name}
      onClose={close}
      actions={
        font.removable && (
          <Action
            destructive
            label={t("settings-fonts-remove")}
            op="remove"
            data={() => ({ family: font.name })}
            done={close}
          />
        )
      }
    >
      <view class="text-title px-1" style={{ fontFamily: font.name }}>
        {t("settings-fonts-sample")}
      </view>
      <Group>
        <LinkRow
          label={t("settings-fonts-open", { family: font.name })}
          value={t("settings-fonts-styles", { count: font.styles })}
          onClick={() => run("open", { file: font.file, token: null }, close)}
        />
        {roles
          .filter((role) => role === "interface" || font.monospace)
          .map((role) => (
            <LinkRow
              label={t("settings-fonts-use-" + role)}
              onClick={() => run("use", { role, family: font.name }, close)}
            />
          ))}
      </Group>
    </Dialog>
  ));
}

function choose(role: Role) {
  const chosen = current()?.[role];
  const fitting = families()!.filter((font) => role === "interface" || font.monospace || font.name === chosen);
  openDialog((close) => (
    <PickerDialog
      title={t("settings-fonts-" + role + "-label")}
      value={() => chosen ?? null}
      options={[["", t("settings-fonts-default")] as const, ...fitting.map(({ name }) => [name, name] as const)]}
      render={(name) => (name ? inItself(name) : t("settings-fonts-default"))}
      onChange={(family) => (family ? run("use", { role, family }) : run("reset", { role }))}
      onClose={close}
    />
  ));
}

const browse = () =>
  openDialog((close) => (
    <PickerDialog
      keepOpen
      title={t("settings-fonts-all")}
      value={() => null}
      options={families()!.map(({ name }) => [name, name] as const)}
      render={inItself}
      onChange={(name) => details(families()!.find((font) => font.name === name)!)}
      onClose={close}
    />
  ));

export function Fonts() {
  const { preview } = computer();
  return (
    <Section title={t("settings-fonts")}>
      {() => {
        const fonts = families();
        if (fonts === undefined) return <Loading label={t("settings-fonts")} />;
        if (!fonts) return <view class="text-body text-muted px-4">{t("settings-change-failed")}</view>;
        return (
          <view class="flex-col gap-2">
            <Tiles>
              {roles.map((role) => {
                const name = () => current()?.[role];
                return (
                  <NavTile
                    label={t("settings-fonts-" + role)}
                    value={() => name() && inItself(name()!)}
                    picture={() => (
                      <view class="font-medium" style={{ fontSize: 46, fontFamily: name() }}>
                        {samples[role]}
                      </view>
                    )}
                    disabled={preview}
                    onClick={() => choose(role)}
                  />
                );
              })}
            </Tiles>
            {!preview && <NavTile icon="type" label={t("settings-fonts-all")} onClick={browse} />}
          </view>
        );
      }}
    </Section>
  );
}
