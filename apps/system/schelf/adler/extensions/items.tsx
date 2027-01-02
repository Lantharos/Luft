import { createEffect, createSignal, every, onCleanup, type Child } from "@lantharos/adler";
import { feed, displaysOn } from "@lantharos/adler/shell";
import { Button, Group, t } from "@lantharos/kontur";
import {
  BUILT_IN_ELEMENTS,
  ELEMENT_PLACES,
  completeArrangement,
  parseArrangement,
  placeElement,
  placeOf,
  storeArrangement,
  type StoredArrangement,
} from "@luft/taskbar";
import type { Extension, PageItem, PageSection } from "./types";
import { shownSections, showing } from "./visibility";
import { run } from "./state.tsx";
import { Heading, edit, jump, picker, row } from "./rows.tsx";
import { preview } from "../store/data.ts";
import { Amount, type Amounts } from "./amounts.tsx";
import { choose, declared, note, toggle } from "./controls";

const stored = feed<StoredArrangement>("schelf.arrangement");
function taskbar(element: string) {
  const arrangement = () => completeArrangement(parseArrangement(stored() ?? []), [...BUILT_IN_ELEMENTS, element]);
  return picker(
    t("settings-extensions-place"),
    ELEMENT_PLACES.map((id) => ({ id, label: t("settings-extensions-place-" + id) })),
    () => placeOf(arrangement(), element),
    (next) => run("arrange", storeArrangement(placeElement(arrangement(), element, next))),
  );
}

function sprite(item: Extract<PageItem, { type: "sprite" }>) {
  const { frames, rate, columns, cell } = item;
  if (!frames.length || columns < 1 || cell < 1) return;
  const size = Math.max(1, Math.floor(56 / cell)) * cell;
  const [frame, select] = createSignal(0);
  const current = () => frames[frame()];
  const rows = Math.floor(frames.reduce((max, v) => Math.max(max, v), 0) / columns) + 1;
  createEffect(() => {
    if (displaysOn() && frames.length > 1 && rate > 0)
      onCleanup(every(Math.max(16, 1000 / rate), () => select((i) => (i + 1) % frames.length)));
  });
  return (
    <view class="overflow-hidden shrink-0" style={{ width: size, height: size }}>
      <image
        class="absolute"
        src={item.image}
        fit="cover"
        style={() => ({
          width: columns * size,
          height: rows * size,
          x: -(current() % columns) * size,
          y: -Math.floor(current() / columns) * size,
        })}
      />
    </view>
  );
}

export function sections(extension: Extension, pages: PageSection[], amounts: Amounts, open: (key: string) => void) {
  const act = (control: string, value: boolean | number | string = true) => {
    if (!preview()) run("act", { id: extension.id, control, value });
  };
  const button = (item: { label: string; danger: boolean; action: string }) => (
    <Button label={item.label} destructive={item.danger} disabled={preview()} onClick={() => act(item.action)} />
  );
  function render(item: PageItem): Child {
    if (!showing(extension, item)) return;
    switch (item.type) {
      case "setting":
        return declared(
          extension,
          extension.settings.find((s) => s.key === item.key)!,
          amounts,
        );
      case "text":
        return note(item.text);
      case "preview":
        return (
          <image
            src={item.image}
            accessibility={{ role: "image", label: item.description }}
            class="w-full h-[156px] rounded-row"
            fit="contain"
          />
        );
      case "switch":
        return row(
          item.title,
          toggle(item.title, item.checked, (on) => act(item.action, on)),
          item.description,
        );
      case "button":
        return row(item.title, button(item), item.description);
      case "entry":
        return (
          <view class="flex-col">
            {jump(
              item.title,
              () => edit(item.title, item.value, (v) => act(item.action, v)),
              item.value || item.placeholder,
            )}
            {note(item.description)}
          </view>
        );
      case "choice":
        return (
          <view class="flex-col">
            {choose(item.title, item.value, item.options, (v) => act(item.action, v))}
            {note(item.description)}
          </view>
        );
      case "slider":
        return (
          <view class="flex-col">
            <Amount
              title={item.title}
              value={() => amounts.slider(item.action)}
              min={item.min}
              max={item.max}
              step={item.step}
              unit={item.unit}
              set={(value) => act(item.action, value)}
            />
            {note(item.description)}
          </view>
        );
      case "row":
        return (
          <view class="flex-col">
            {item.action ? jump(item.title, () => act(item.action!), item.value) : row(item.title, note(item.value))}
            {note(item.description)}
          </view>
        );
      case "sprite":
        return (
          <view class="items-center gap-3">
            {sprite(item)}
            <view class="grow min-w-0 flex-col">
              {row(
                item.title,
                item.action && item.checked !== null && toggle(item.title, item.checked, (on) => act(item.action!, on)),
                item.description,
              )}
              <view class="gap-2 flex-wrap">{item.actions.map(button)}</view>
            </view>
          </view>
        );
      case "list":
        return item.items.length
          ? item.items.map((entry) => (
              <view class="items-center gap-3">
                {entry.image && <image class="size-11 rounded-small" src={entry.image} fit="contain" />}
                <view class="flex-col min-w-0 grow">
                  {row(
                    entry.title,
                    <view class="gap-2 flex-wrap">{entry.actions.map(button)}</view>,
                    entry.description,
                  )}
                </view>
              </view>
            ))
          : note(item.empty);
      case "taskbar-place":
        return taskbar(item.element);
      case "group":
        return (
          <view class="flex-col">
            {row(item.title, note(item.value), item.description)}
            <view class="pl-4 flex-col">{item.items.map(render)}</view>
          </view>
        );
      case "page":
        return jump(item.title, () => open(item.key), item.value);
    }
  }
  return shownSections(extension, pages).map((section) => (
    <view class="flex-col gap-2">
      {section.title && <Heading title={section.title} />}
      {note(section.description)}
      <Group>{section.items.map(render)}</Group>
    </view>
  ));
}
