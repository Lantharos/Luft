interface BlueScreenProps {
  heading: string;
  items?: string[];
  /** The item to choose. */
  choose?: string;
  prompt?: string;
}

const INK = "#b9bcd6";

/** One of the firmware’s own screens, which are always in English. */
export function BlueScreen({ heading, items = [], choose, prompt }: BlueScreenProps) {
  return (
    <view
      class="w-full flex-col items-center"
      style={{ height: 112, radius: 10, padding: [9, 6, 9, 6], background: "#0a0a96", color: INK, family: "mono", fontSize: 10.5, lineHeight: 1.4 }}
    >
      <view>{heading}</view>
      <view class="grow w-full flex-col items-center justify-center">
        {prompt}
        {items.map((item) => (
          <view
            class="justify-center px-2"
            style={{ width: 160, ...(item === choose ? { background: "#f2f2f2", color: "#0a0a96" } : {}) }}
          >
            {item}
          </view>
        ))}
      </view>
    </view>
  );
}
