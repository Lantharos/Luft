import { createSignal, forgetImage, onCleanup, open, tone, tw, type Child, type Color } from "@lantharos/adler";
import { Button, Icon, Scroll, Selectable, Spinner, colors, t } from "@lantharos/kontur";
import { forgetPictures, loadPictures, type Shade, type Text } from "../../commands.ts";
import type { Pager } from "../view.tsx";

const ink: Record<Shade, Color> = {
  text: colors.text,
  comment: colors.muted,
  keyword: { light: "#98406b", dark: "#f0a2c3" },
  constant: { light: "#7450ab", dark: "#c6a7f3" },
  string: { light: "#376747", dark: "#aad39c" },
  function: { light: "#385f95", dark: "#91bff5" },
  type: colors.accent,
};
type Block = Text["blocks"][number];
type Line = Text["lines"][number];

const code = (lines: Line[]) => (
  <view
    class="font-mono text-caption"
    spans={lines.flatMap((line, index) => [
      ...line.map(([shade, text]) => ({ text: text.replaceAll("\t", "    "), color: tone(ink[shade]) })),
      ...(index < lines.length - 1 ? [{ text: "\n" }] : []),
    ])}
  />
);

function paragraphs(blocks: Block[]) {
  if (blocks[0]?.[0] === "row") {
    const rows = blocks.map(([, value]) => value.split("\t"));
    const columns = Math.max(...rows.map((row) => row.length));
    return rows.map((row) => (
      <view class="gap-3 items-center">
        {Array.from({ length: columns }, (_, i) => (
          <view class="text-body tabular-nums text-text truncate grow min-w-0 w-0" style={{ maxWidth: 210 }}>
            {row[i] ?? ""}
          </view>
        ))}
      </view>
    ));
  }
  if (blocks[0]?.[0] === "slide") {
    return (
      <view class="flex-col px-8 py-10 gap-4">
        {blocks.map(([kind, value]) =>
          kind === "slide" ? (
            <view class="text-page font-semibold text-text mb-3">{value}</view>
          ) : (
            <view class="text-title text-text">{value}</view>
          ),
        )}
      </view>
    );
  }
  const urls = [...new Set(blocks.filter(([kind]) => kind === "remote").map(([, url]) => url))];
  if (!urls.length) return blocks.map((block) => paragraph(block));
  const [visible, show] = createSignal(false);
  const results = urls.map(() => createSignal<string | null | undefined>(undefined));
  function load() {
    show(true);
    void loadPictures(urls, ({ index, path }) => results[index]![1](path));
  }
  onCleanup(() => {
    if (!visible()) return;
    void forgetPictures();
    for (const [path] of results) if (path()) forgetImage(path()!);
  });
  return (
    <>
      {() =>
        !visible() && (
          <view class="items-center gap-3">
            <view class="grow text-body text-muted">{t("ui-remote-images-hidden")}</view>
            <Button label={t("ui-remote-images-show")} onClick={load} />
          </view>
        )
      }
      {blocks.map((block) =>
        block[0] !== "remote"
          ? paragraph(block)
          : () => {
              if (!visible()) return;
              const path = results[urls.indexOf(block[1])][0]();
              return path === undefined ? (
                <Spinner />
              ) : path ? (
                paragraph(["picture", path])
              ) : (
                paragraph(["link", block[1]])
              );
            },
      )}
    </>
  );
}

function paragraph([style, value]: Block) {
  switch (style) {
    case "empty-archive":
      return <view class="text-body text-muted">{t("rover-details-items", { count: Number(value) })}</view>;
    case "file":
    case "folder":
      return (
        <view class="items-center gap-3">
          <Icon
            name={style === "folder" ? "folder" : "text-x-generic"}
            size={19}
            color={style === "folder" ? colors.accent : colors.muted}
          />
          <view class="grow min-w-0 text-body truncate-middle">{value}</view>
        </view>
      );
    case "picture":
      return <image src={value} class="w-full h-[202px]" fit="contain" />;
    case "link":
      return (
        <view
          class="text-caption truncate"
          style={{ color: colors.accent }}
          accessibility={{ role: "button", label: value }}
          onClick={() => open(value)}
        >
          {value}
        </view>
      );
    case "title":
      return <view class="text-title font-semibold text-text">{value}</view>;
    case "heading":
      return <view class="text-label font-semibold text-text">{value}</view>;
    case "code":
      return <view class="font-mono text-caption text-text rounded-small bg-hover p-3">{value.trimEnd()}</view>;
    case "plain":
      return <view class="font-mono text-caption text-text">{value}</view>;
    case "body":
      return <view class="text-label text-text">{value}</view>;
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
    if (style === "slide" && length) {
      parts.push([]);
      length = 0;
    }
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

export function Reading({ text, pager }: { text: Text; pager: Pager }) {
  const pages = paginate(text);
  pager.total(pages.length);
  return (
    <view class="w-full h-full flex-col px-6 py-5">
      {() => (
        <Scroll>
          <Selectable style={tw("gap-3")}>{pages[pager.index()]()}</Selectable>
        </Scroll>
      )}
    </view>
  );
}
