import { createMemo } from "@lantharos/adler";
import { Button, IconButton, openDialog, PickerDialog, Section, t, Tiles } from "@lantharos/kontur";
import { change } from "../../shared/settings";
import { ticker } from "../../system/language/clock";
import { WidgetFace } from "./face";
import { widgets, type Widget } from "./options";
import { chosenWidgets } from "./preview";

const MOST = 4;
const label = (name: Widget) => t(`settings-lock-${name}`);

export function Widgets() {
  const now = ticker();
  const selected = createMemo(chosenWidgets);
  const save = (list: Widget[]) => change({ "luft.lock-screen-widgets": list });
  const move = (index: number, by: number) => {
    const list = selected().slice();
    const [moved] = list.splice(index, 1);
    list.splice(index + by, 0, moved!);
    save(list);
  };
  const add = () =>
    openDialog((close) => (
      <PickerDialog
        title={t("settings-lock-add")}
        value={() => null}
        options={widgets.map((name) => [name, label(name)] as const)}
        leading={(name) => <WidgetFace name={name} size={34} now={now} />}
        onChange={(name) => save([...selected(), name])}
        onClose={close}
      />
    ));
  return (
    <Section
      title={t("settings-lock-widgets")}
      action={
        <Button
          icon="plus"
          label={t("settings-lock-add-open")}
          disabled={() => selected().length >= MOST}
          onClick={add}
        />
      }
    >
      {() =>
        selected().length > 0 && (
          <Tiles columns={MOST} narrowest={150}>
            {selected().map((name, i) => {
              const widget = label(name);
              return (
                <view
                  class="grow flex-col items-center gap-2 pt-4 pb-2 px-2 rounded-group bg-raised"
                  accessibility={{ role: "group", label: widget }}
                >
                  <WidgetFace name={name} now={now} size={68} />
                  <view class="text-body font-medium truncate" style={{ maxWidth: "100%" }}>
                    {widget}
                  </view>
                  <view class="items-center">
                    <IconButton
                      icon="arrow-left"
                      label={t("settings-lock-left", { widget })}
                      disabled={!i}
                      onClick={() => move(i, -1)}
                    />
                    <IconButton
                      icon="x"
                      label={t("settings-lock-remove", { widget })}
                      onClick={() => save(selected().toSpliced(i, 1))}
                    />
                    <IconButton
                      icon="arrow-right"
                      label={t("settings-lock-right", { widget })}
                      disabled={i === selected().length - 1}
                      onClick={() => move(i, 1)}
                    />
                  </view>
                </view>
              );
            })}
          </Tiles>
        )
      }
    </Section>
  );
}
