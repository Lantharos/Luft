import { createSignal } from "@lantharos/adler";
import { colors, IconButton, TextField } from "@luft/kontur";

export function Find({ value }: { value: string }) {
  const [query, setQuery] = createSignal(value);
  const [exact, setExact] = createSignal(false);
  const [regex, setRegex] = createSignal(false);
  return (
    <view
      class="absolute top-2 right-2 items-center gap-0.5 p-1 rounded-row bg-popup"
      style={{ width: 380, boxShadow: { y: 3, blur: 14, color: "#00000038" } }}
    >
      <view class="grow min-w-0">
        <TextField
          compact
          label="Find"
          value={query}
          onChange={setQuery}
          trailing={<view class="text-caption text-muted tabular-nums pr-1">2 of 5</view>}
        />
      </view>
      <IconButton
        icon="case-sensitive"
        size={17}
        label="Match case"
        selected={exact}
        onClick={() => setExact(!exact())}
      />
      <IconButton
        icon="regex"
        size={15}
        label="Regular expression"
        selected={regex}
        onClick={() => setRegex(!regex())}
      />
      <view class="w-px h-4 mx-0.5" style={{ background: colors.line }} />
      <IconButton icon="go-up" size={15} label="Previous match" onClick={() => {}} />
      <IconButton icon="go-down" size={15} label="Next match" onClick={() => {}} />
      <IconButton icon="x" size={14} label="Close" onClick={() => {}} />
    </view>
  );
}
