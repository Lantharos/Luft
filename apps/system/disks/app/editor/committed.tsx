import { createEffect, createSignal, untrack, type Accessor, type Child } from "@lantharos/adler";
import { focused, TextField } from "@lantharos/kontur";

interface CommittedProps {
  label: string;
  value: Accessor<string>;
  commit: (text: string) => void;
  placeholder?: string;
  trailing?: Child;
  autoFocus?: boolean;
}

/** A field that applies what was typed on Enter or once it’s left. */
export function Committed({ value, commit, ...field }: CommittedProps) {
  const id = Symbol(field.label);
  const [text, write] = createSignal(untrack(value));
  const done = () => {
    const typed = untrack(text);
    if (typed !== untrack(value)) commit(typed);
    write(untrack(value));
  };
  createEffect(() => write(value()));
  let inside = false;
  createEffect(() => {
    const now = focused() === id;
    if (inside && !now) done();
    inside = now;
  });
  return (
    <TextField
      {...field}
      id={id}
      selectAll
      value={text}
      onChange={write}
      onSubmit={done}
      onCancel={() => write(untrack(value))}
    />
  );
}
