import { createMemo, type Accessor } from "@lantharos/adler";
import { List, type ListProps } from "@lantharos/kontur";
import type { Entry } from "../commands.ts";
import type { Browser } from "../model.ts";
import type { Sizing } from "../navigation/preferences.ts";
import { fills, measure, shape } from "../preview/pictures/shapes.ts";
import { mostlyMedia } from "./gallery.ts";
import { Tile } from "./items.tsx";
import { Photo } from "./photo.tsx";

type Props = Omit<ListProps<Entry, string>, "children" | "rowHeight"> & {
  app?: Browser;
  sizing: Pick<Sizing, "grid" | "zoom">;
};

/** Files as tiles, or as a wall of photos when that’s mostly what they are. */
export function Grid({ app, sizing: { grid, zoom }, ...list }: Props) {
  const wall = createMemo(() => mostlyMedia(list.items(), (entry) => !entry.directory && !entry.locked));
  const shared = {
    ...list,
    onZoom: zoom,
    rowHeight: () => grid() + 64,
    columns: (width: number) => Math.round(width / (grid() + 72)),
  };
  return () =>
    wall() ? (
      <Wall app={app} list={shared} grid={grid} />
    ) : (
      <List {...shared}>{(item) => () => <Tile app={app} entry={item()} size={grid} />}</List>
    );
}

function Wall({
  app,
  list,
  grid,
}: {
  app: Props["app"];
  list: Omit<ListProps<Entry, string>, "children">;
  grid: Accessor<number>;
}) {
  const ready = measure(list.items);
  return () =>
    ready() && (
      <List {...list} wall={{ height: () => grid() * 2, shape, covers: fills }}>
        {(item) => {
          const photo = createMemo(() => fills(item()));
          const size = () => (item().directory ? 1 : 0.7) * grid();
          return () => (photo() ? <Photo app={app} entry={item()} /> : <Tile app={app} entry={item()} size={size} />);
        }}
      </List>
    );
}
