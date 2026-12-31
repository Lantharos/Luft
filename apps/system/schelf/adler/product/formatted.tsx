export interface Span {
  text: string;
  strong?: boolean;
  emphasis?: boolean;
  code?: boolean;
  href?: string;
}

export interface Block {
  kind: "heading" | "paragraph" | "item" | "code" | "quote";
  /** How many lists it’s in. */
  depth?: number;
  number?: number;
  spans: Span[];
}

const INDENT = 22;

export const plain = (spans: Span[]) => spans.map(({ text }) => text).join("");

export const length = (blocks: Block[]) => blocks.reduce((sum, { spans }) => sum + plain(spans).length, 0);

export const paragraph = (text: string): Block[] => (text ? [{ kind: "paragraph", spans: [{ text }] }] : []);

function cut(block: Block, most: number): Block {
  const spans: Span[] = [];
  let left = most;
  for (const span of block.spans) {
    if (span.text.length >= left) {
      spans.push({ ...span, text: span.text.slice(0, left).replace(/\s+\S*$/, "") + "…" });
      break;
    }
    spans.push(span);
    left -= span.text.length;
  }
  return { ...block, spans };
}

/** The start of a text, up to about as many letters. */
export function intro(blocks: Block[], most: number) {
  let left = most;
  const end = blocks.findIndex((block) => (left -= length([block])) < 0);
  if (end < 0) return blocks;
  const start = blocks.slice(0, end);
  const leadsOn = (block: Block) => block.kind === "heading" || plain(block.spans).endsWith(":");
  const kept = start.slice(0, start.findLastIndex((block) => !leadsOn(block)) + 1);
  return kept.length ? kept : [...start, cut(blocks[end]!, most - length(start))];
}

function Text({ spans }: { spans: Span[] }) {
  return <view>{plain(spans)}</view>;
}

function space({ kind }: Block, before?: Block) {
  if (!before) return 0;
  if (kind === "heading") return 18;
  return kind === "item" && before.kind === "item" ? 5 : 12;
}

function shape({ kind, depth = 0, number, spans }: Block) {
  const text = <Text spans={spans} />;
  switch (kind) {
    case "heading":
      return (
        <view class="flex-col font-semibold" accessibility={{ role: "heading" }}>
          {text}
        </view>
      );
    case "code":
      return <view class="flex-col rounded-row bg-recess px-3.5 py-3 font-mono text-body">{text}</view>;
    case "quote":
      return (
        <view class="gap-3 text-muted">
          <view class="w-[3px] shrink-0 rounded-full bg-line" />
          <view class="flex-col grow min-w-0">{text}</view>
        </view>
      );
    case "item":
      return (
        <view style={{ padding: [0, 0, 0, (depth - 1) * INDENT] }}>
          <view class="shrink-0 text-muted tabular-nums" style={{ minWidth: INDENT }}>
            {number === undefined ? "•" : number + "."}
          </view>
          <view class="flex-col grow min-w-0">{text}</view>
        </view>
      );
    case "paragraph":
      return (
        <view class="flex-col" style={{ padding: [0, 0, 0, depth * INDENT] }}>
          {text}
        </view>
      );
  }
}

/** Text its author formatted, such as a description or what’s new in a release. */
export function Formatted({ blocks }: { blocks: Block[] }) {
  return (
    <view class="flex-col text-label font-normal leading-[1.6]">
      {blocks.map((block, index) => (
        <view class="flex-col" style={{ margin: [space(block, blocks[index - 1]), 0, 0, 0] }}>
          {shape(block)}
        </view>
      ))}
    </view>
  );
}
