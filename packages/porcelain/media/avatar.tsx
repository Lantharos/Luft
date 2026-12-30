/** Someone’s picture, or their initials. */
export function Avatar({ picture, name, size = 32 }: { picture?: string | null; name: string; size?: number }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => [...word][0]!.toUpperCase())
    .join("");
  return (
    <view
      class="shrink-0 items-center justify-center overflow-hidden rounded-full bg-control font-semibold"
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      accessibility={{ role: "image", label: name }}
    >
      {picture ? <image class="size-full" src={picture} fit="cover" /> : initials}
    </view>
  );
}
