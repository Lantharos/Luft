import { createMemo, For, tone, windowScale, withScheme } from "@lantharos/adler";
import { colors } from "@lantharos/kontur";
import { stageShadow } from "../shell/stage.tsx";
import { exact } from "./column.ts";
import type { Reader } from "./reader.ts";
import type { Area } from "./text.ts";

const RADIUS = 6;
const MATCH = "#ffd60070";
const CURRENT_MATCH = "#ff8a00a0";

function Mark({ area: [left, top, right, bottom], scale, color }: { area: Area; scale: () => number; color: string }) {
  return (
    <view
      class="absolute"
      style={() => ({
        inset: [top * scale(), null, null, left * scale()],
        width: (right - left) * scale(),
        height: (bottom - top) * scale(),
        background: color,
        radius: 1.5,
      })}
    />
  );
}

/** What is selected and what was found on a page. */
function Marks({ reader: { find, selection, scale }, page }: { reader: Reader; page: number }) {
  return (
    <>
      {() =>
        find
          .on(page)
          .map(({ areas, current }) =>
            areas.map((area) => <Mark area={area} scale={scale} color={current ? CURRENT_MATCH : MATCH} />),
          )
      }
      {() => selection.on(page).map((area) => <Mark area={area} scale={scale} color={tone(colors.accent) + "50"} />)}
    </>
  );
}

/** What's in sight of a page that is zoomed in on, as sharp as the screen is. */
function Close({ reader: { drawn, scale }, page }: { reader: Reader; page: number }) {
  const part = createMemo(() => {
    const picture = drawn(`part:${page}`);
    return picture?.scale === scale() * windowScale() ? picture : undefined;
  });
  return () => {
    const picture = part();
    if (!picture) return;
    const { x, y, width, height } = picture.cut;
    const pixels = windowScale();
    return (
      <image
        class="absolute"
        src={`frame:${picture.name}`}
        style={{ inset: [y / pixels, null, null, x / pixels], width: width / pixels, height: height / pixels }}
      />
    );
  };
}

function Page({ reader, page }: { reader: Reader; page: number }) {
  const { sizes, scale, corner, drawn } = reader;
  const [width, height] = sizes[page]!;
  return (
    <view
      class="absolute"
      style={() => {
        const [x, y] = corner(page);
        return {
          inset: [0, null, null, 0],
          x,
          y,
          width: exact(width * scale()),
          height: exact(height * scale()),
          background: "#ffffff",
          radius: RADIUS,
          boxShadow: stageShadow,
          settle: "follow",
        };
      }}
    >
      {() => {
        const picture = drawn(`page:${page}`);
        return picture && <image class="absolute size-full" style={{ radius: RADIUS }} src={`frame:${picture.name}`} />;
      }}
      <Close reader={reader} page={page} />
      {withScheme(
        () => "light",
        () => (
          <Marks reader={reader} page={page} />
        ),
      )}
    </view>
  );
}

/** The pages in sight. */
export function Pages({ reader }: { reader: Reader }) {
  return (
    <For each={reader.shown} by={(page) => page}>
      {(page) => <Page reader={reader} page={page()} />}
    </For>
  );
}
