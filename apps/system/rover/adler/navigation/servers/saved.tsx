import { IconButton, SidebarItem, Spinner, t } from "@luft/kontur";
import { connect, connecting, forget, servers } from "./state.tsx";

export function SavedServers({ active }: { active: () => string | undefined }) {
  return () =>
    servers()?.[1]?.map(({ name, uri }) => (
      <view class="items-center">
        <view class="grow min-w-0 flex-col">
          <SidebarItem
            icon="server"
            label={name}
            selected={() => active() === uri}
            trailing={() => connecting() === uri && <Spinner />}
            onClick={() => connect(uri, true)}
          />
        </view>
        <IconButton icon="x" label={t("rover-sidebar-remove-named", { name })} onClick={() => forget(uri, true)} />
      </view>
    ));
}
