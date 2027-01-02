import {
  Button,
  bytes,
  Icon,
  MenuButton,
  NavTile,
  Row,
  Section,
  t,
  Tiles,
  type IconName,
  type PlainMessageId,
} from "@lantharos/kontur";
import { policy, type User, type Users } from "../../commands";
import { Managed } from "../../shared/managed";
import { change, type Operation, type Target } from "./change";
import type { Disk } from "./state";

const labels: Record<Operation, PlainMessageId> = {
  add: "settings-homes-add-open",
  create: "settings-homes-create-open",
  enable: "settings-homes-enable-open",
  erase: "settings-homes-erase-open",
  fingerprint: "settings-homes-fingerprint-open",
  remove: "settings-homes-remove-open",
  replace: "settings-homes-replace-open",
  request: "settings-homes-request-open",
  reseal: "settings-homes-reseal-open",
  reset: "settings-homes-reset-open",
  restore: "settings-homes-restore-open",
  retire: "settings-homes-retire-open",
};

const icons: Partial<Record<Operation, IconName>> = {
  reset: "key-round",
  retire: "user-round",
  restore: "archive-restore",
  erase: "trash",
  reseal: "shield-check",
  create: "key-round",
  replace: "refresh-cw",
  remove: "trash",
  request: "users-round",
  enable: "microchip",
  fingerprint: "fingerprint",
};

function AccountMenu({ actions }: { actions: Target[] }) {
  const groups = () => [
    actions.map((target) => ({
      label: t(labels[target.operation]),
      icon: icons[target.operation],
      destructive: target.operation === "erase" || target.operation === "retire",
      onClick: () => change(target),
    })),
  ];
  return <MenuButton icon="ellipsis" label={t("settings-more")} groups={groups} />;
}

interface HomesProps {
  disk: Disk;
  required: boolean;
  users: Users;
}

/** How this person’s own files unlock when the computer starts. */
export function Homes({ disk, required, users: { me, others } }: HomesProps) {
  const { trusted, secureBootChanged: needsTrust } = disk;
  const hasKey = ({ userName }: User) => disk.recoveryUsers.includes(userName);
  const missing = others.filter((person) => !hasKey(person)).map((person) => person.realName || person.userName);
  const setup = me.administrator && !trusted && disk.tpmUnlocks;
  const option = (operation: Operation, detail?: string) => (
    <NavTile
      icon={icons[operation]}
      label={t(labels[operation])}
      detail={detail}
      onClick={() => change({ operation, user: me.userName, required: required || trusted })}
    />
  );
  const state = trusted
    ? "settings-homes-trusted"
    : setup && !hasKey(me)
      ? "settings-homes-need-key"
      : "settings-homes-signed-in";
  return (
    <Section title={t("settings-homes-title")}>
      <NavTile
        icon={trusted && needsTrust ? "shield-alert" : trusted ? "shield-check" : "lock-keyhole"}
        label={t(trusted ? "settings-homes-trusted-on" : "settings-homes-password-unlock")}
        detail={t(state)}
        trailing={
          trusted &&
          me.administrator &&
          !needsTrust && <AccountMenu actions={[{ operation: "reseal", user: me.userName }]} />
        }
      />
      <Tiles fill>
        {option(hasKey(me) ? "replace" : "create")}
        {hasKey(me) && !required && !trusted && option("remove")}
        {trusted && me.administrator && needsTrust && option("reseal")}
        {setup &&
          (missing.length > 0
            ? option("request", t("settings-homes-missing", { users: missing.join(", ") }))
            : hasKey(me) && option("enable"))}
        {trusted && option("fingerprint")}
      </Tiles>
    </Section>
  );
}

/** What an administrator can do with other people’s encrypted accounts. */
export function administration(disk: Disk, required: boolean) {
  const canAdd = policy().accounts.add;
  const protectedKey = required || disk.trusted;
  return {
    add: canAdd ? (
      <Button
        icon="plus"
        label={t(labels.add)}
        onClick={() => change({ operation: "add", user: "", required: protectedKey })}
      />
    ) : (
      <Managed />
    ),
    menu(user: string) {
      const actions: Target[] = [{ operation: "retire", user }];
      if (disk.recoveryUsers.includes(user)) actions.unshift({ operation: "reset", user });
      return <AccountMenu actions={actions} />;
    },
    kept: disk.keptHomes.map(({ user, id: home, size }) => {
      const actions: Target[] = [{ operation: "erase", user, home }];
      if (canAdd) actions.unshift({ operation: "restore", user, home });
      return (
        <Row
          leading={
            <view class="size-8 shrink-0 rounded-full items-center justify-center bg-control">
              <Icon name="archive-restore" size={16} />
            </view>
          }
          label={user}
          detail={t("settings-homes-kept", { size: bytes(size) })}
        >
          <AccountMenu actions={actions} />
        </Row>
      );
    }),
  };
}
