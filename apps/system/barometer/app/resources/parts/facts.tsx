import { Dialog, Group, openDialog, Selectable, t, ToolbarButton } from "@lantharos/kontur";

export type Fact = readonly [label: string, value: string | 0 | null | undefined | false];

/** What’s known about something, leaving out what isn’t. */
export function Facts({ facts }: { facts: Fact[] }) {
  return (
    <Group>
      {facts.map(
        ([label, value]) =>
          value && (
            <view class="gap-4 px-3 py-2.5">
              <view class="shrink-0 text-body text-muted" style={{ width: 150 }}>
                {label}
              </view>
              <view class="grow min-w-0 text-body">
                <Selectable>{value}</Selectable>
              </view>
            </view>
          ),
      )}
    </Group>
  );
}

/** Opens what doesn’t change about a part of the computer. */
export function FactsButton({ title, facts }: { title: string; facts: () => Fact[] }) {
  return (
    <ToolbarButton
      icon="info"
      label={t("barometer-details")}
      onClick={() =>
        openDialog((close) => (
          <Dialog title={title} size="medium" onClose={close}>
            <Facts facts={facts()} />
          </Dialog>
        ))
      }
    />
  );
}
