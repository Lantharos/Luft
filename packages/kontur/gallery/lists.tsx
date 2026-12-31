import { createMemo, createSignal } from "@lantharos/adler";
import { Button, colors, createSelection, Empty, Icon, List, SearchField, Segmented } from "../index.ts";
import { announce } from "./state.ts";

interface File {
  id: number;
  name: string;
  size: string;
}

const places = ["Prizren", "Tirana", "Gjakova", "Berlin", "Hamburg", "Köln", "Zagreb", "Split", "Rijeka", "Pristina"];
const subjects = ["Letter", "Photo", "Map", "Invoice", "Ticket", "Recipe"];
const files: File[] = Array.from({ length: 100_000 }, (_, id) => ({
  id,
  name: `${places[id % places.length]} ${subjects[id % subjects.length]} ${id + 1}`,
  size: `${1 + ((id * 7) % 90)} MB`,
}));

const shapes = [1.5, 0.67, 1, 1.78, 3.2, 0.75, 1.33];
const tones = ["#5b7a99", "#b0785a", "#6d8f6b", "#8a6f9e", "#b39a55"];

export function Lists() {
  const [view, setView] = createSignal("list");
  const [query, search] = createSignal("");
  const found = createMemo(() => {
    const wanted = query().trim().toLowerCase();
    return wanted ? files.filter(({ name }) => name.toLowerCase().includes(wanted)) : files;
  });
  const sections = createMemo(() =>
    query()
      ? null
      : [
          { key: "today", label: "Today", count: 7 },
          { key: "older", label: "Older", count: found().length - 7 },
        ],
  );
  const selection = createSelection(found, ({ id }) => id);
  const open = ({ name }: File) => announce({ title: `Opened ${name}` });
  const menu = (chosen: File[]) =>
    chosen.length
      ? [
          [{ label: "Open", icon: "external-link", run: () => open(chosen[0]!) }],
          [
            {
              label: chosen.length > 1 ? `Delete ${chosen.length} files` : "Delete",
              icon: "user-trash",
              destructive: true,
            },
          ],
        ]
      : [[{ label: "New folder", icon: "folder-new" }]];
  const shared = {
    label: "Files",
    items: found,
    selection,
    sections,
    name: ({ name }: File) => name,
    onOpen: open,
    menu,
    main: true,
    location: query,
    empty: () => (
      <Empty icon="search" title="No matches" action={<Button label="Clear search" onClick={() => search("")} />} />
    ),
  };
  return (
    <view class="flex-col grow min-h-0">
      <view class="shrink-0 items-center gap-3 px-5 pb-2">
        <view class="grow">
          <SearchField label="Search files" value={query} onChange={search} />
        </view>
        <Segmented
          label="View"
          current={view}
          options={[
            ["list", "List"],
            ["grid", "Grid"],
            ["wall", "Wall"],
          ]}
          choose={setView}
        />
      </view>
      <view class="grow min-h-0">
        {() =>
          view() === "wall" ? (
            <List
              {...shared}
              rowHeight={118}
              columns={(width) => Math.floor(width / 132)}
              wall={{ height: () => 160, shape: ({ id }) => shapes[id % shapes.length]!, covers: () => true }}
            >
              {(file) => () => (
                <view
                  class="size-full items-center justify-center"
                  style={{ background: tones[file().id % tones.length] }}
                >
                  <Icon name="image" size={28} color="#ffffff90" />
                </view>
              )}
            </List>
          ) : view() === "list" ? (
            <List {...shared} rowHeight={44}>
              {(file) => (
                <view class="grow min-w-0 items-center gap-3 px-3">
                  <Icon name="file-text" size={18} color={colors.muted} />
                  <view class="grow min-w-0 text-body truncate">{() => file().name}</view>
                  <view class="text-caption text-muted">{() => file().size}</view>
                </view>
              )}
            </List>
          ) : (
            <List {...shared} rowHeight={118} columns={(width) => Math.floor(width / 132)}>
              {(file) => (
                <view class="grow min-w-0 flex-col items-center gap-2 px-2">
                  <Icon name="file-text" size={44} color={colors.muted} />
                  <view class="w-full justify-center text-body truncate">{() => file().name}</view>
                </view>
              )}
            </List>
          )
        }
      </view>
    </view>
  );
}
