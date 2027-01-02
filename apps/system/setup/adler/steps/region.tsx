import { Button, NavTile, openDialog, PickerDialog, t, Tiles } from "@lantharos/kontur";
import { Clock, Greeting, Keycaps } from "../drawings/regional.tsx";
import { Page } from "../frame.tsx";
import { greeting } from "../regional/greetings.ts";
import { LANGUAGES } from "../regional/languages.ts";
import { next } from "../state/flow.ts";
import {
  catalog,
  chooseKeyboard,
  chooseLanguage,
  chooseZone,
  city,
  keyboard,
  keyboardId,
  keyboardName,
  language,
  letters,
  zone,
  zones,
} from "../state/regional.ts";

const pickLanguage = () =>
  openDialog((close) => (
    <PickerDialog
      title={t("setup-region-language")}
      current={() => language().locale}
      options={LANGUAGES.map(({ locale, name }) => [locale, name] as const)}
      choose={(locale) => chooseLanguage(LANGUAGES.find((language) => language.locale === locale)!)}
      onClose={close}
    />
  ));

const pickKeyboard = () =>
  openDialog((close) => (
    <PickerDialog
      title={t("setup-region-keyboard")}
      current={() => keyboardId(keyboard())}
      options={catalog().keyboards.map((entry) => [keyboardId(entry), entry.name] as const)}
      choose={(id) => chooseKeyboard(catalog().keyboards.find((entry) => keyboardId(entry) === id)!)}
      onClose={close}
    />
  ));

const pickZone = () =>
  openDialog((close) => (
    <PickerDialog
      title={t("setup-region-time-zone")}
      current={zone}
      options={zones().map(({ id, city }) => [id, city] as const)}
      terms={(id) => zones().find((zone) => zone.id === id)!.country}
      trailing={(id) => (
        <view class="text-body text-muted">{zones().find((zone) => zone.id === id)!.country}</view>
      )}
      choose={(id) => chooseZone(id)}
      onClose={close}
    />
  ));

/** What the computer speaks, types and goes by. */
export function Region() {
  return (
    <Page
      title={t("setup-region-title")}
      actions={<Button primary label={t("setup-continue")} onClick={next} />}
    >
      <Tiles columns={3} narrowest={180}>
        <NavTile
          label={t("setup-region-language")}
          value={() => language().name}
          picture={
            <view class="items-center justify-center" style={{ height: 232 }}>
              <Greeting word={() => greeting(language())} />
            </view>
          }
          onClick={pickLanguage}
        />
        <NavTile
          label={t("setup-region-keyboard")}
          value={keyboardName}
          picture={<Keycaps letters={letters} />}
          onClick={pickKeyboard}
        />
        <NavTile
          label={t("setup-region-time-zone")}
          value={city}
          picture={<Clock zone={zone} />}
          onClick={pickZone}
        />
      </Tiles>
    </Page>
  );
}
