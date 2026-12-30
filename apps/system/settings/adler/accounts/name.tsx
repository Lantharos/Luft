import { createSignal, type Accessor } from "@lantharos/adler";
import { IconButton, Spinner, TextField, t } from "@luft/porcelain";

export function EditableName(props: {
  name: Accessor<string>;
  label: string;
  edit: string;
  save?: (name: string, done: () => void) => void;
  busy: Accessor<boolean>;
  clear: () => void;
}) {
  const [editing, show] = createSignal(false);
  const [value, set] = createSignal("");
  const cancel = () => {
    if (props.busy()) return;
    props.clear();
    show(false);
  };
  const invalid = () => !value().trim() || value().trim() === props.name();
  const submit = () => {
    if (!props.busy() && !invalid()) props.save?.(value().trim(), () => show(false));
  };
  return () =>
    editing() ? (
      <view class="items-center gap-1">
        <TextField
          label={props.label}
          autoFocus
          selectAll
          value={value}
          onChange={(name) => {
            if (!props.busy()) set(name);
          }}
          onSubmit={submit}
          onCancel={cancel}
        />
        {() =>
          props.busy() ? (
            <Spinner />
          ) : (
            <>
              <IconButton icon="check" label={t("settings-users-save")} disabled={invalid} onClick={submit} />
              <IconButton icon="x" label={t("settings-users-cancel")} onClick={cancel} />
            </>
          )
        }
      </view>
    ) : (
      <view class="items-center gap-2">
        <view class="text-[28px] font-semibold truncate" style={{ shrink: 1 }}>
          {props.name}
        </view>
        {props.save && (
          <IconButton
            icon="pen-line"
            label={props.edit}
            onClick={() => {
              set(props.name());
              show(true);
            }}
          />
        )}
      </view>
    );
}
