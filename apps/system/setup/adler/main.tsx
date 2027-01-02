import { type Child } from "@lantharos/adler";
import { colors, Dialogs, frameRadius, PageTransition, WindowDragRegion } from "@lantharos/kontur";
import { index, step, type Step } from "./state/flow.ts";
import { Account } from "./steps/account.tsx";
import { Destination } from "./steps/destination/page.tsx";
import { Finishing } from "./steps/finishing.tsx";
import { HandedOver } from "./steps/handedOver.tsx";
import { NetworkStep } from "./steps/network.tsx";
import { NetworkType } from "./steps/networkType.tsx";
import { Owner } from "./steps/owner.tsx";
import { Ready } from "./steps/ready.tsx";
import { Region } from "./steps/region.tsx";
import { SignIn } from "./steps/signIn.tsx";
import { Welcome } from "./steps/welcome.tsx";

const pages: Record<Step, () => Child> = {
  welcome: Welcome,
  region: Region,
  network: NetworkStep,
  owner: Owner,
  destination: Destination,
  account: Account,
  finishing: Finishing,
  "network-type": NetworkType,
  "sign-in": SignIn,
  ready: Ready,
  "handed-over": HandedOver,
};

export function Main() {
  return (
    <view
      class="size-full flex-col glass text-label font-medium overflow-hidden"
      style={{ radius: frameRadius, background: colors.glass, color: colors.text }}
    >
      <view class="grow min-h-0">
        <PageTransition location={step} view={step} depth={index}>
          {() => pages[step()]()}
        </PageTransition>
      </view>
      <view class="absolute" style={{ inset: [0, 0, null, 0], height: 40 }}>
        <WindowDragRegion />
      </view>
      <Dialogs />
    </view>
  );
}
