import type { Accessor } from "@lantharos/adler";
import { AppIcon, colors, createSelection, Icon, List, Spinner, t } from "@luft/kontur";
import { change, settings } from "../monitor/settings.ts";
import { shown, sortedBy, type Column } from "./columns.ts";
import { lines, toggle, type Line } from "./tree.ts";

const ROW = 40;
const MARGIN = 12;

export const selection = createSelection<Line, string>(lines, ({ key }) => key, { multiple: false });

function Heading({ id, label, column }: { id: string; label: string; column?: Column }) {
  const sorted = () => settings().sort.column === id;
  return (
    <view
      class="h-8 shrink-0 items-center gap-1 px-2 rounded-small"
      style={{
        width: column?.width,
        grow: column ? 0 : 1,
        justify: column && !column.words ? "end" : "start",
        hover: { background: colors.hover },
      }}
      accessibility={() => ({ role: "button", label, checked: sorted() })}
      onClick={() => change({ sort: sortedBy(settings().sort, id) })}
    >
      {() =>
        sorted() && (
          <Icon
            name={settings().sort.direction === "ascending" ? "arrow-up" : "arrow-down"}
            size={12}
            color={colors.accent}
          />
        )
      }
      <view
        class="min-w-0 text-caption font-medium truncate"
        style={() => ({ color: sorted() ? colors.accent : colors.muted })}
      >
        {label}
      </view>
    </view>
  );
}

function Fold({ line, open }: { line: Accessor<Line>; open: Accessor<boolean> }) {
  return (
    <view
      class="size-6 shrink-0 items-center justify-center rounded-full"
      style={{ hover: { background: colors.hover }, margin: [0, -4, 0, -2] }}
      focusable={false}
      accessibility={() => ({ role: "button", label: t(open() ? "barometer-fold" : "barometer-unfold") })}
      onClick={() => toggle(line())}
    >
      <view style={() => ({ rotate: open() ? 90 : 0, settle: "smooth" })}>
        <Icon name="chevron-right" size={14} color={colors.muted} />
      </view>
    </view>
  );
}

function Cell({ line, column }: { line: Accessor<Line>; column: Column }) {
  const row = () => {
    const now = line();
    if (now.kind === "process") return now.row;
    return now.kind === "app" && !column.own ? now.row : null;
  };
  const weight = () => {
    const now = row();
    return (now && column.weight?.(now)) || 0;
  };
  return (
    <view class="h-full shrink-0 py-[3px]" style={{ width: column.width }}>
      <view
        class="absolute rounded-small bg-accent"
        style={() => ({ inset: [3, 1, 3, 1], opacity: weight() * 0.42 })}
      />
      <view
        class="grow min-w-0 items-center px-2 text-body tabular-nums"
        style={{ justify: column.words ? "start" : "end" }}
      >
        <view class="min-w-0 truncate" style={() => ({ color: weight() > 0.05 ? colors.text : colors.muted })}>
          {() => {
            const now = row();
            return now ? column.text(now) : "";
          }}
        </view>
      </view>
    </view>
  );
}

function Name({ line }: { line: Accessor<Line> }) {
  const { kind } = line();
  const inside = () => {
    const now = line();
    return now.kind === "window" || (now.kind === "process" && now.inside);
  };
  const icon = () => {
    const now = line();
    return now.kind === "process" ? now.icon : now.kind === "group" ? null : now.entry.icon;
  };
  const note = () => {
    const now = line();
    return now.kind === "group" ? undefined : now.note;
  };
  const members = () => {
    const now = line();
    return now.kind === "app" && now.entry.processes > 1 ? now.entry.processes : "";
  };
  return (
    <view class="grow min-w-0 items-center gap-2.5" style={() => ({ padding: [0, 8, 0, inside() ? 42 : 8] })}>
      {kind === "app" && <Fold line={line} open={() => (line() as { open: boolean }).open} />}
      <AppIcon src={icon} size={inside() ? 18 : 24} />
      <view class="min-w-0 text-body truncate" style={() => ({ color: inside() ? colors.muted : colors.text })}>
        {() => line().title}
      </view>
      <view class="shrink-0 text-caption text-muted tabular-nums">{members}</view>
      {() => note() === "stopping" && <Spinner size={13} color={colors.muted} />}
      {() => {
        const said = note();
        return (
          said && (
            <view
              class="shrink-0 text-caption"
              style={{ color: said === "unresponsive" ? colors.danger : colors.muted }}
            >
              {t(`barometer-note-${said}`)}
            </view>
          )
        );
      }}
    </view>
  );
}

function Task({ line }: { line: Accessor<Line> }) {
  const first = line();
  if (first.kind === "group")
    return (
      <view class="size-full items-center gap-2.5 px-2">
        <Fold line={line} open={() => (line() as { open: boolean }).open} />
        <view class="text-label font-semibold">{first.title}</view>
        <view class="text-body text-muted tabular-nums">{() => (line() as { count: number }).count}</view>
      </view>
    );
  return (
    <view class="size-full items-center">
      <Name line={line} />
      {() => first.kind !== "window" && shown().map((column) => <Cell line={line} column={column} />)}
    </view>
  );
}

/** What runs, with how much of the computer it takes. */
export function Table() {
  return (
    <view class="grow min-h-0 flex-col">
      <view class="shrink-0" style={{ padding: [0, MARGIN, 0, MARGIN] }}>
        <Heading id="name" label={t("barometer-column-name")} />
        {() => shown().map((column) => <Heading id={column.id} label={column.label} column={column} />)}
      </view>
      <List
        main
        label={t("barometer-processes-title")}
        items={lines}
        selection={selection}
        rowHeight={ROW}
        margin={MARGIN}
        name={({ title }) => title}
        onOpen={(line) => toggle(line)}
      >
        {(line) => <Task line={line} />}
      </List>
    </view>
  );
}
