import { createMemo } from "@lantharos/adler";
import { Button, createSelection, Dialog, List, openDialog, t } from "@lantharos/kontur";
import type { DeadKey } from "../commands.ts";
import type { LayoutEditor } from "../layout/editor.ts";
import { examplesOf } from "../layout/letters.ts";

const ROW = 52;
/** Ends on half a row, so that it’s clear there are more. */
const MOST_ROWS = 7.5;
const EXAMPLES = 118;

interface AccentsProps {
  editor: LayoutEditor;
  title: string;
  accents: () => DeadKey[];
  choose: (accent: DeadKey) => void;
  add?: () => void;
}

/** The accents there are, by name and by what they make. */
export const openAccents = ({ editor, title, accents, choose, add }: AccentsProps) =>
  openDialog((close) => {
    const selection = createSelection(accents, ({ keysym }) => keysym, { multiple: false });
    const height = createMemo(() => Math.min(MOST_ROWS, Math.ceil(accents().length / 2)) * ROW);
    return (
      <Dialog title={title} size="large" onClose={close}>
        <view class="flex-col" style={() => ({ height: height(), margin: [0, -8, 0, -8] })}>
          <List
            main
            label={title}
            items={accents}
            selection={selection}
            columns={() => 2}
            rowHeight={ROW}
            margin={0}
            name={({ name }) => name}
            onOpen={(accent) => {
              close();
              choose(accent);
            }}
            openOnClick
          >
            {(accent) => (
              <view class="absolute inset-0 items-center gap-3 px-4">
                <view class="shrink-0" style={{ width: EXAMPLES, fontSize: 19, fontWeight: 500 }}>
                  {() => examplesOf(accent(), editor.letters())}
                </view>
                <view class="grow min-w-0 text-body text-muted truncate">{() => accent().name}</view>
              </view>
            )}
          </List>
        </view>
        {add && (
          <view>
            <Button
              label={t("keyboards-dead-new")}
              onClick={() => {
                close();
                add();
              }}
            />
          </view>
        )}
      </Dialog>
    );
  });
