import { createSignal } from "@lantharos/adler";
import { colors, Icon, LinkRow, MenuPopup, Row, SelectRow, Stepper, SwitchRow, t } from "@lantharos/kontur";
import { setIndent, setReturns, settings } from "../commands.ts";
import { showPalette } from "../palette/palette.tsx";
import { change } from "../settings.ts";
import type { Open } from "../workspace/tabs.ts";
import { encodingName } from "./encodings.ts";
import { lineEnds, pickEncoding, pickLanguage } from "./pickers.tsx";

const WIDEST_INDENT = 8;

/** What a document is written in and where the caret is, over the end of the page. */
export function Details({ open }: { open: Open }) {
  const { document, file } = open;
  const [shown, show] = createSignal(false);
  const language = () => file().title ?? t("draft-plain-text");
  const place = () => {
    const { carets, selected, line, column } = document.state();
    if (carets > 1) return t("draft-status-cursors", { count: carets });
    return selected ? t("draft-status-selected", { count: selected }) : `${line}:${column}`;
  };
  const then = (pick: () => void) => () => {
    show(false);
    pick();
  };
  return (
    <view
      class="absolute right-3 bottom-3 h-8 p-[3px] items-center rounded-full bg-popup text-caption text-muted tabular-nums"
      style={{ boxShadow: { y: 2, blur: 10, color: "#0000002e" } }}
      onPointer={() => {}}
    >
      <view
        class="h-full items-center px-2.5 rounded-full hover:bg-hover"
        accessibility={() => ({ role: "button", label: t("draft-command-go-to-line"), value: place() })}
        onClick={() => showPalette(":")}
      >
        {place}
      </view>
      <view
        class="h-full items-center gap-1.5 pl-2.5 pr-2 rounded-full hover:bg-hover"
        style={() => ({ background: shown() ? colors.selected : undefined })}
        accessibility={() => ({ role: "button", label: t("draft-language"), value: language() })}
        onClick={() => show(true)}
      >
        <view class="text-text font-semibold">{language}</view>
        <Icon name="chevron-up" size={12} color={colors.muted} />
        {() =>
          shown() && (
            <MenuPopup width={380} side="top" align="end" gap={9} onClose={() => show(false)}>
              <LinkRow label={t("draft-language")} value={language} onClick={then(pickLanguage)} />
              <LinkRow
                label={t("draft-encoding")}
                value={() => encodingName(file().encoding)}
                onClick={then(pickEncoding)}
              />
              <SelectRow
                label={t("draft-indent")}
                value={() => file().spaces}
                options={[
                  [false, t("draft-indent-tabs")],
                  [true, t("draft-indent-spaces")],
                ]}
                onChange={(spaces) => void setIndent(document.id, spaces, file().width)}
              />
              <Row label={t("draft-indent-width")}>
                <Stepper
                  label={t("draft-indent-width")}
                  value={() => file().width}
                  min={1}
                  max={WIDEST_INDENT}
                  onChange={(width) => void setIndent(document.id, file().spaces, width)}
                />
              </Row>
              <SelectRow
                label={t("draft-line-ends")}
                value={() => file().returns}
                options={lineEnds()}
                onChange={(returns) => void setReturns(document.id, returns)}
              />
              <SwitchRow
                label={t("draft-wrap")}
                checked={() => settings().wrap}
                onChange={(wrap) => change({ wrap })}
              />
            </MenuPopup>
          )
        }
      </view>
    </view>
  );
}
