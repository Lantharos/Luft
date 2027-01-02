import { createSignal, For, open as openLink, untrack, type Style } from "@lantharos/adler";
import { colors, Icon, RichText, Scroll, Selectable, type TextPart } from "@lantharos/kontur";
import type { Block, Mark, Part } from "../commands.ts";
import { spansOf } from "../editor/looks.ts";
import { parentOf } from "../names.ts";
import { open } from "../workspace/opening.ts";
import type { Open } from "../workspace/tabs.ts";
import { createReading, type Placed } from "./blocks.ts";

const SIZES = [27, 21, 17, 15.5];
const INDENT = 22;
const LINE = 25;
const WIDEST = 640;

type Kind<K extends string> = Extract<Block, Record<K, object>>[K];
type Follow = (href: string) => void;

function Text({ parts, style, follow }: { parts: Part[]; style?: Style; follow: Follow }) {
  const shown: TextPart[] = parts.map(({ href, ...part }) => ({ ...part, href: href ?? undefined }));
  return <RichText parts={shown} style={style} onLink={follow} />;
}

function MarkOf({ mark }: { mark: Mark }) {
  if (mark === "none") return null;
  if (mark === "dot") return <view class="size-[5px] rounded-full" style={{ background: colors.muted }} />;
  if (mark.number !== undefined) return <view class="text-muted tabular-nums">{mark.number}.</view>;
  const done = mark.box;
  return (
    <view
      class="size-[17px] items-center justify-center"
      style={{
        radius: 5,
        background: done ? colors.accent : undefined,
        borderWidth: done ? 0 : 1.5,
        borderColor: colors.muted,
      }}
    >
      {done && <Icon name="check" size={12} color={colors.accentText} />}
    </view>
  );
}

function Table({ sides, rows, follow }: Kind<"table"> & { follow: Follow }) {
  return (
    <view class="flex-col mb-4">
      {rows.map((row, index) => (
        <view>
          {index > 0 && <view class="absolute top-0 left-0 right-0 h-px" style={{ background: colors.line }} />}
          {row.map((cell, column) => (
            <view class="grow w-0 min-w-0 py-1.5 pr-3" style={{ justify: sides[column] }}>
              <Text parts={cell} style={{ fontWeight: index ? undefined : 650 }} follow={follow} />
            </view>
          ))}
        </view>
      ))}
    </view>
  );
}

/** A picture as large as it is, as far as there is room. */
function Picture({ path, label, width, height }: Kind<"picture">) {
  const [room, measure] = createSignal(WIDEST);
  const shown = () => Math.min(room(), width ?? room());
  return (
    <view class="flex-col mb-4" onLayout={measure} accessibility={{ role: "image", label }}>
      <image
        class="rounded-row"
        fit="contain"
        src={path}
        style={() => ({ width: shown(), height: width ? (shown() * height) / width : height })}
      />
    </view>
  );
}

function Piece({ placed, follow }: { placed: Placed; follow: Follow }) {
  const { block, above } = placed;
  const room = above === "item" ? 10 : 0;
  if (block === "rule") return <view class="h-px my-5" style={{ background: colors.line }} />;
  if (block.heading) {
    const { level, parts } = block.heading;
    const size = SIZES[Math.min(level, SIZES.length) - 1]!;
    const top = above === "nothing" ? 0 : size * 0.95;
    return (
      <Text
        parts={parts}
        style={{ fontSize: size, fontWeight: 700, lineHeight: 1.1, margin: [top, 0, 8, 0] }}
        follow={follow}
      />
    );
  }
  if (block.paragraph) return <Text parts={block.paragraph.parts} style={{ margin: [room, 0, 12, 0] }} follow={follow} />;
  if (block.quote)
    return (
      <view class="gap-3.5" style={{ margin: [room, 0, 14, 0] }}>
        <view class="w-[3px] shrink-0 rounded-full" style={{ background: colors.control }} />
        <view class="grow min-w-0 text-muted">
          <Text parts={block.quote.parts} follow={follow} />
        </view>
      </view>
    );
  if (block.item) {
    const { depth, mark, parts } = block.item;
    const done = typeof mark === "object" && mark.box;
    return (
      <view class="gap-2.5" style={{ margin: [0, 0, 6, depth * INDENT] }}>
        <view class="shrink-0 items-center justify-center" style={{ width: 18, height: LINE }}>
          <MarkOf mark={mark} />
        </view>
        <view class="grow min-w-0" style={{ opacity: done ? 0.55 : 1 }}>
          <Text parts={parts} follow={follow} />
        </view>
      </view>
    );
  }
  if (block.table) return <Table {...block.table} follow={follow} />;
  if (block.picture) return <Picture {...block.picture} />;
  return (
    <view class="rounded-row bg-raised px-4 py-3 mt-1 mb-4 overflow-hidden">
      <view
        style={{ family: "mono", fontSize: 13, lineHeight: 1.25, fontWeight: 400 }}
        spans={() => spansOf(block.code!.lines)}
      />
    </view>
  );
}

/** A Markdown document the way it reads. It keeps up with a text beside it that is `share` of the way down. */
export function Reader({ open: shown, share }: { open: Open; share?: () => number }) {
  const blocks = createReading(shown);
  const follow = (href: string) => {
    if (/^(https?|mailto):/i.test(href)) return openLink(href);
    const file = decodeURI(href.split("#")[0]!);
    const path = shown.file().path;
    if (file && path) void open(file.startsWith("/") ? file : `${parentOf(path)}/${file}`);
  };
  return (
    <Scroll aside={!!share} share={share}>
      <Selectable>
        <view class="justify-center px-8 pt-7 pb-16">
          <view
            class="grow min-w-0 flex-col"
            style={{ maxWidth: WIDEST, fontSize: 15.5, lineHeight: 1.35, fontWeight: 450 }}
          >
            <For each={blocks} by={({ key }) => key}>
              {(placed) => <Piece placed={untrack(placed)} follow={follow} />}
            </For>
          </view>
        </view>
      </Selectable>
    </Scroll>
  );
}
