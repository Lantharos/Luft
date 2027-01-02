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
import {
  chosenFonts,
  computer,
  fonts,
  openFont,
  removeFont,
  useFont,
  type FontFamily,
  type Role,
} from "../../commands";
import { Action } from "../../shared/dialogs";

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
            onClick={async () => {
              await removeFont(font.name);
              close();
            }}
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
          onClick={() => void openFont(font.file).then(close)}
        />
        {roles
          .filter((role) => role === "interface" || font.monospace)
          .map((role) => (
            <LinkRow
              label={t(`settings-fonts-use-${role}`)}
              onClick={() => void useFont(role, font.name).then(close)}
            />
          ))}
      </Group>
    </Dialog>
  ));
}

function choose(role: Role) {
  const chosen = chosenFonts()?.[role];
  const fitting = fonts()!.filter((font) => role === "interface" || font.monospace || font.name === chosen);
  openDialog((close) => (
    <PickerDialog
      title={t(`settings-fonts-${role}-label`)}
      value={() => chosen ?? null}
      options={[["", t("settings-fonts-default")] as const, ...fitting.map(({ name }) => [name, name] as const)]}
      render={(name) => (name ? inItself(name) : t("settings-fonts-default"))}
      onChange={(family) => void useFont(role, family || undefined)}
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
      options={fonts()!.map(({ name }) => [name, name] as const)}
      render={inItself}
      onChange={(name) => details(fonts()!.find((font) => font.name === name)!)}
      onClose={close}
    />
  ));

export function Fonts() {
  const { preview } = computer();
  return (
    <Section title={t("settings-fonts")}>
      {() => {
        const families = fonts();
        if (families === undefined) return <Loading label={t("settings-fonts")} />;
        if (!families) return <view class="text-body text-muted px-4">{t("settings-change-failed")}</view>;
        return (
          <view class="flex-col gap-2">
            <Tiles>
              {roles.map((role) => {
                const name = () => chosenFonts()?.[role] ?? undefined;
                return (
                  <NavTile
                    label={t(`settings-fonts-${role}`)}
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
