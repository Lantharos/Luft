import { createMemo } from "@lantharos/adler";
import { Button, Group, IconButton, openDialog, PickerDialog, Row, Section, t } from "@luft/kontur";
import { change, read } from "../shared/controls";
import { ticker } from "../language/clock";
import { WidgetFace } from "./face";
import { widgets, type Widget } from "./options";

const MOST = 4;
const label = (name: Widget) => t("settings-lock-" + name);

export function Widgets() {
  const now = ticker();
  const selected = createMemo(() => read<Widget[]>("luft.lock-screen-widgets"));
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
        current={() => null}
        options={widgets.map((name) => [name, label(name)] as const)}
        leading={(name) => <WidgetFace name={name} size={34} now={now} />}
        choose={(name) => save([...selected(), name])}
        onClose={close}
      />
    ));
  return (
    <Section
      title={t("settings-lock-widgets")}
      action={<Button icon="plus" label={t("settings-lock-add-open")} disabled={() => selected().length >= MOST} onClick={add} />}
    >
      {() =>
        selected().length > 0 && (
          <Group>
            {selected().map((name, i) => {
              const widget = label(name);
              return (
                <Row label={widget} leading={<WidgetFace name={name} now={now} size={40} />}>
                  <view class="items-center">
                    <IconButton
                      icon="arrow-left"
                      label={t("settings-lock-left", { widget })}
                      disabled={!i}
                      onClick={() => move(i, -1)}
                    />
                    <IconButton
                      icon="arrow-right"
                      label={t("settings-lock-right", { widget })}
                      disabled={i === selected().length - 1}
                      onClick={() => move(i, 1)}
                    />
                    <IconButton
                      icon="x"
                      label={t("settings-lock-remove", { widget })}
                      onClick={() => save(selected().toSpliced(i, 1))}
                    />
                  </view>
                </Row>
              );
            })}
          </Group>
        )
      }
    </Section>
  );
}
