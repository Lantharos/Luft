import { createSignal, cursor, onCleanup, open, tone, type Child, type Key, type Style } from "@lantharos/adler";
import { colors } from "../theme/colors.ts";
import { pointAtLink, pointedLink } from "./link.ts";

export interface TextPart {
  text: string;
  strong?: boolean;
  emphasis?: boolean;
  code?: boolean;
  /** Opens in the browser, or the app that handles the address. */
  href?: string;
}

/** A paragraph with links, code and emphasis in it. Tab reaches its links and the arrow keys go between them. */
export function RichText({ parts, style }: { parts: TextPart[]; style?: Style }): Child {
  const links = parts.flatMap(({ href }, index) => (href ? [index] : []));
  const [focused, focus] = createSignal(false);
  const [current, choose] = createSignal(0);
  const reached = () => parts[links[current()]!]!;
  onCleanup(() => point(undefined));

  function point(span: number | undefined) {
    const href = span === undefined ? undefined : parts[span]!.href;
    if (href === pointedLink()) return;
    pointAtLink(href);
    cursor(href ? "pointer" : span === undefined ? "default" : "text");
  }
  function press({ key }: Key) {
    if (key === "Return" || key === "KP_Enter") open(reached().href!);
    else if (key === "Left" || key === "Right")
      choose((at) => Math.max(0, Math.min(links.length - 1, at + (key === "Left" ? -1 : 1))));
    else return;
    return true;
  }
  const spans = () =>
    parts.map(({ text, strong, emphasis, code, href }, index) => {
      const faded = focused() && links[current()] !== index;
      return {
        text,
        weight: strong || href ? 600 : undefined,
        italic: emphasis,
        mono: code,
        color: href && tone(colors.accent) + (faded ? "99" : ""),
      };
    });
  if (!links.length) return <view style={style} spans={spans()} />;
  return (
    <view
      class="rounded-row"
      style={style}
      spans={spans}
      accessibility={() => ({ role: "link", label: reached().text })}
      onSpanHover={point}
      onClick={(span) => {
        const href = span !== undefined && parts[span]!.href;
        if (href) open(href);
      }}
      onFocus={focus}
      onFocusKey={press}
    />
  );
}
