import { createSignal, type Accessor, type Child } from "@lantharos/adler";
import { colors, t } from "@luft/kontur";
import { normalized, snap } from "./layout";
import { bounds, type Display } from "./model";

const HEIGHT = 256;
const MARGIN = 40;

interface StageProps {
  displays: Accessor<Display[]>;
  mirrored: Accessor<boolean>;
  selected: Accessor<string>;
  select: (id: string) => void;
  move: (id: string, x: number, y: number) => void;
}

export function StageFrame({ children, onLayout }: { children: Child; onLayout?: (width: number) => void }) {
  return (
    <view class="items-center justify-center bg-raised rounded-group overflow-hidden" style={{ height: HEIGHT }} onLayout={onLayout}>
      {children}
    </view>
  );
}

/** The displays as they stand on the desk. Dragging one moves it beside another. */
export function Stage({ displays, mirrored, selected, select, move }: StageProps) {
  const [width, resize] = createSignal(0);
  return (
    <StageFrame onLayout={resize}>
      {() => {
        const boxes = normalized(displays().map(bounds));
        const across = Math.max(...boxes.map((box) => box.x + box.width));
        const down = Math.max(...boxes.map((box) => box.y + box.height));
        if (width() < 2 * MARGIN) return;
        const zoom = Math.min((width() - 2 * MARGIN) / across, (HEIGHT - 2 * MARGIN) / down);
        const shown = mirrored() ? boxes.slice(0, 1) : boxes;
        return shown.map((box) => {
          const [delta, setDelta] = createSignal({ x: 0, y: 0 });
          const left = (width() - across * zoom) / 2 + box.x * zoom;
          const top = (HEIGHT - down * zoom) / 2 + box.y * zoom;
          const name = mirrored() ? t("settings-display-mirrored") : displays().find(({ id }) => id === box.id)!.name;
          const main = displays()[0]!.id === box.id;
          return (
            <view
              class="absolute rounded-row p-2.5 items-center justify-center bg-control hover:bg-controlHover"
              style={() => ({
                inset: [0, null, null, 0],
                x: left + delta().x,
                y: top + delta().y,
                width: box.width * zoom,
                height: box.height * zoom,
                borderWidth: 2,
                borderColor: mirrored() || selected() === box.id ? colors.accent : "#00000000",
              })}
              accessibility={() => ({
                role: "radio",
                label: main && !mirrored() ? t("settings-display-arrangement-main", { name }) : name,
                checked: mirrored() || selected() === box.id,
              })}
              onClick={() => select(box.id)}
              onDrag={
                shown.length === 1
                  ? undefined
                  : {
                      start: () => select(box.id),
                      move: (x, y) => setDelta({ x, y }),
                      cancel: () => setDelta({ x: 0, y: 0 }),
                      end: () => {
                        const next = snap(boxes, box.id, box.x + delta().x / zoom, box.y + delta().y / zoom);
                        setDelta({ x: 0, y: 0 });
                        if (next) move(box.id, next.x, next.y);
                      },
                    }
              }
            >
              {main && <view class="absolute top-1.5 left-3 right-3 h-[3px] rounded-full bg-muted opacity-50" />}
              <view class="text-caption font-medium truncate">{name}</view>
            </view>
          );
        });
      }}
    </StageFrame>
  );
}
