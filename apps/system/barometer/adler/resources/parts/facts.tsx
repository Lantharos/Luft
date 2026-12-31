import { Dialog, Group, openDialog, t, ToolbarButton, ValueRow } from "@luft/kontur";

export type Fact = readonly [label: string, value: string | 0 | null | undefined | false];

/** Opens what doesn’t change about a part of the computer. */
export function FactsButton({ title, facts }: { title: string; facts: () => Fact[] }) {
  return (
    <ToolbarButton
      icon="info"
      label={t("barometer-details")}
      onClick={() =>
        openDialog((close) => (
          <Dialog title={title} size="medium" onClose={close}>
            <Group>{facts().map(([label, value]) => value && <ValueRow label={label} value={value} />)}</Group>
          </Dialog>
        ))
      }
    />
  );
}
