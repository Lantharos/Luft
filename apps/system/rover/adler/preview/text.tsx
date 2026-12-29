import { createEffect, createSignal, feed, forgetImage, onCleanup, onKey, open, post, type Child } from "@lantharos/adler";
import { Button, IconButton, Scroll, Spinner, colors, t } from "@luft/porcelain";

type Block = ["plain" | "body" | "title" | "heading" | "code" | "link" | "picture" | "remote", string];
const ink = {
  text: colors.text,
  comment: colors.muted,
  keyword: { light: "#98406b", dark: "#f0a2c3" },
  constant: { light: "#7450ab", dark: "#c6a7f3" },
  string: { light: "#376747", dark: "#aad39c" },
  function: { light: "#385f95", dark: "#91bff5" },
  type: colors.accent,
};
type Line = [keyof typeof ink, string][];
export type Text = { blocks: Block[]; truncated: boolean; lines: Line[] };

function code(lines: Line[]) {
  return (
    <view class="flex-col">
      {lines.map((line) => (
        <view class="flex-wrap" style={{ minHeight: 17 }}>
          {line.map(([tone, text]) => (
            <view class="font-mono text-[13px]" style={{ color: ink[tone] }}>
              {text.replaceAll("\t", "    ")}
            </view>
          ))}
        </view>
      ))}
    </view>
  );
}

let serial = 0;
const received = feed<[number, number, string | null]>("preview.picture");

function paragraphs(blocks: Block[]) {
  const urls = [...new Set(blocks.filter(([kind]) => kind === "remote").map(([, url]) => url))];
  if (!urls.length) return blocks.map((block) => paragraph(block));
  const [visible, show] = createSignal(false);
  const id = ++serial;
  const results = urls.map(() => createSignal<string | null | undefined>(undefined));
  createEffect(() => {
    const data = received();
    if (data?.[0] === id) results[data[1]][1](data[2]);
  });
  onCleanup(() => {
    if (!visible()) return;
    post("rover.preview", { action: "pictures", id, urls: [] });
    for (const [path] of results) if (path()) forgetImage(path()!);
  });
  return (
    <>
      {() =>
        !visible() && (
          <view class="items-center gap-3">
            <view class="grow text-sm text-muted">{t("ui-remote-images-hidden")}</view>
            <Button
              label={t("ui-remote-images-show")}
              onClick={() => {
                show(true);
                post("rover.preview", { action: "pictures", id, urls });
              }}
            />
          </view>
        )
      }
      {blocks.map((block) =>
        block[0] !== "remote"
          ? paragraph(block)
          : () => {
              if (!visible()) return;
              const path = results[urls.indexOf(block[1])][0]();
              return path === undefined ? <Spinner /> : path ? paragraph(["picture", path]) : paragraph(["link", block[1]]);
            },
      )}
    </>
  );
}

function paragraph([style, value]: Block) {
  switch (style) {
    case "picture":
      return <image src={value} class="w-full h-[202px] rounded-lg" fit="contain" />;
    case "link":
      return (
        <view
          class="text-[13px] truncate"
          style={{ color: colors.accent }}
          accessibility={{ role: "button", label: value }}
          onClick={() => open(value)}
        >
          {value}
        </view>
      );
    case "title":
      return <view class="text-[23px] font-semibold text-text">{value}</view>;
    case "heading":
      return <view class="text-[18px] font-semibold text-text">{value}</view>;
    case "code":
      return <view class="font-mono text-[13px] text-text rounded-lg bg-hover p-3">{value.trimEnd()}</view>;
    case "plain":
      return <view class="font-mono text-[13px] text-text">{value}</view>;
    case "body":
      return <view class="text-[15px] text-text">{value}</view>;
  }
}

function paginate({ blocks, truncated, lines }: Text) {
  const pages: (() => Child)[] = [];
  let startLine = 0;
  let tokens = 0;
  for (let i = 0; i < lines.length; i++) {
    tokens += lines[i].length;
    if (tokens >= 350 || i - startLine >= 79 || i === lines.length - 1) {
      const part = lines.slice(startLine, i + 1);
      pages.push(() => code(part));
      startLine = i + 1;
      tokens = 0;
    }
  }
  const parts: Block[][] = [[]];
  let length = 0;
  for (const [style, value] of blocks) {
    let start = 0;
    while (start < value.length) {
      if (length >= 8192 || parts.at(-1)!.length >= 80) {
        parts.push([]);
        length = 0;
      }
      let end = ["link", "picture", "remote"].includes(style) ? value.length : Math.min(value.length, start + 8192);
      if (end < value.length) {
        const newline = value.lastIndexOf("\n", end - 1);
        if (newline >= start + 4096) end = newline + 1;
        else if (/[\uD800-\uDBFF]/.test(value[end - 1])) end--;
      }
      parts.at(-1)!.push([style, value.slice(start, end)]);
      length += end - start;
      start = end;
    }
  }
  if (truncated) parts.at(-1)!.push(["body", "…"]);
  for (const part of parts) if (part.length || !pages.length) pages.push(() => paragraphs(part));
  return pages;
}

export function Reading({ text }: { text: Text }) {
  const pages = paginate(text);
  const [page, select] = createSignal(0);
  const step = (by: number) => select((at) => Math.max(0, Math.min(at + by, pages.length - 1)));
  onKey(({ key }) => {
    if (key === "Next") step(1);
    if (key === "Prior") step(-1);
  });
  return (
    <view class="flex-col min-h-0 gap-2">
      <view class="h-[400px] flex-col min-h-0 rounded-xl bg-recess px-5 py-4">
        {() => (
          <Scroll>
            <view class="flex-col gap-3">{pages[page()]()}</view>
          </Scroll>
        )}
      </view>
      {pages.length > 1 && (
        <view class="items-center justify-center gap-2">
          <IconButton
            icon="go-previous"
            label={t("rover-preview-previous-page")}
            disabled={() => !page()}
            onClick={() => step(-1)}
          />
          <view class="text-sm text-muted tabular-nums">{() => `${page() + 1} / ${pages.length}`}</view>
          <IconButton
            icon="go-next"
            label={t("rover-preview-next-page")}
            disabled={() => page() === pages.length - 1}
            onClick={() => step(1)}
          />
        </view>
      )}
    </view>
  );
}
