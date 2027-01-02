import { createSignal } from "@lantharos/adler";
import { enter, Section, Sections, Segmented, t, Tiles } from "@lantharos/kontur";
import { toggleTile } from "../../shared/controls";
import { read } from "../../shared/settings";
import { Background } from "./background";
import { Clock } from "./clock";
import { Layout } from "./layout";
import { LockPicture } from "./preview";
import { Widgets } from "./widgets";

const WIDEST = 432;
const parts = ["clock", "picture", "widgets", "layout"] as const;
type Shown = (typeof parts)[number];

export function LockScreen() {
  const [shown, show] = createSignal<Shown>("clock");
  const [signIn, showSignIn] = createSignal(false);
  const [width, resize] = createSignal(WIDEST);
  const options = () => {
    switch (shown()) {
      case "clock":
        return <Clock />;
      case "picture":
        return <Background />;
      case "widgets":
        return <Widgets />;
      case "layout":
        return <Layout showSignIn={showSignIn} />;
    }
  };
  return (
    <Sections>
      <view class="flex-col gap-4 items-center">
        <view
          class="w-full overflow-hidden rounded-group bg-recess"
          onLayout={resize}
          style={() => ({ maxWidth: WIDEST, height: (width() * 9) / 16 })}
        >
          <LockPicture signIn={() => shown() === "layout" && signIn()} />
        </view>
        <Segmented
          label={t("settings-page-lock")}
          value={shown}
          options={parts.map((id) => [id, t(`settings-lock-${id}`)] as const)}
          onChange={show}
        />
      </view>
      {() => (
        <view class="flex-col gap-7" style={enter(0, 5, 1, 170)}>
          {options()}
        </view>
      )}
      <Section title={t("settings-lock-notifications")}>
        {() => (
          <Tiles fill>
            {toggleTile("notifications.show-in-lock-screen", "settings-lock-show-notifications", "bell")}
            {read("notifications.show-in-lock-screen") &&
              toggleTile("luft.lock-screen-content", "settings-lock-show-content", "messages-square")}
          </Tiles>
        )}
      </Section>
    </Sections>
  );
}
