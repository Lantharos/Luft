import type { Child } from "@lantharos/adler";
import { Button, Dialog, openDialog, Selectable, t } from "@lantharos/kontur";

export type Fact = [label: string, value: string] | false | "" | null;

/** What there is to know about a drive or partition, to read or copy. */
export const openFacts = (title: string, facts: Fact[], more?: (close: () => void) => Child) =>
  openDialog((close) => (
    <Dialog
      size="medium"
      title={title}
      onClose={close}
      actions={<Button primary label={t("disks-done")} onClick={close} />}
    >
      <Selectable style={{ gap: 10 }}>
        {facts.map(
          (fact) =>
            fact && (
              <view class="items-start gap-5">
                <view class="shrink-0 text-body text-muted" style={{ width: 128 }}>
                  {fact[0]}
                </view>
                <view class="grow w-0 text-body">{fact[1]}</view>
              </view>
            ),
        )}
      </Selectable>
      {more?.(close)}
    </Dialog>
  ));
