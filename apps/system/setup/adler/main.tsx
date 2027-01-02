import { render, type Child } from "@lantharos/adler";
import { colors, Dialogs, formats, frameRadius, PageTransition, WindowDragRegion } from "@lantharos/kontur";
import { index, phase, step, type Step } from "./state/flow.ts";
import { follow as followInstaller, lookAtDrives } from "./state/install.ts";
import { follow as followNetwork } from "./state/network.ts";
import { follow as followSticks } from "./state/organization.ts";
import { adoptFormats, start as startRegional } from "./state/regional.ts";
import { Account } from "./steps/account.tsx";
import { Destination } from "./steps/destination/page.tsx";
import { Finishing } from "./steps/finishing.tsx";
import { HandedOver } from "./steps/handedOver.tsx";
import { NetworkStep } from "./steps/network/page.tsx";
import { NetworkType } from "./steps/networkType.tsx";
import { Organization } from "./steps/organization.tsx";
import { Owner } from "./steps/owner.tsx";
import { Ready } from "./steps/ready.tsx";
import { Region } from "./steps/region.tsx";
import { SecureBoot } from "./steps/secureBoot.tsx";
import { SignIn } from "./steps/signIn.tsx";
import { Welcome } from "./steps/welcome.tsx";

const pages: Record<Step, () => Child> = {
  welcome: Welcome,
  region: Region,
  network: NetworkStep,
  owner: Owner,
  organization: Organization,
  destination: Destination,
  account: Account,
  finishing: Finishing,
  "network-type": NetworkType,
  "secure-boot": SecureBoot,
  "sign-in": SignIn,
  ready: Ready,
  "handed-over": HandedOver,
};

/** Starts what this start of the computer needs to know and to follow. */
function begin() {
  if (phase === "first-boot") void adoptFormats(formats());
  if (phase === "first-boot" || phase === "handover") return;
  void startRegional();
  followNetwork();
  followInstaller();
  if (phase === "unclaimed") return;
  followSticks();
  if (phase === "live") void lookAtDrives();
}

function Main() {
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

begin();
render(Main);
