import { app } from "@lantharos/adler/shell";
import { AppIcon, openDialog, PickerDialog } from "@lantharos/kontur";

const iconOf = (id: string) => (id ? app(id).icon : null);

/** An app’s icon by its desktop id. */
export const appLeading = (id: string, size: number) => <AppIcon src={() => iconOf(id)} size={size} />;

export function chooseApp(
  title: string,
  options: readonly (readonly [id: string, name: string])[],
  current: string | null,
  choose: (id: string) => void,
) {
  openDialog((close) => (
    <PickerDialog
      title={title}
      value={() => current}
      options={options}
      onChange={choose}
      leading={(id) => appLeading(id, 26)}
      onClose={close}
    />
  ));
}
