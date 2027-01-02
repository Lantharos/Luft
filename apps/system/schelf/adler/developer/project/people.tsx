import { Button, t } from "@lantharos/kontur";
import { day } from "../../store/data.ts";
import { change } from "../change.tsx";
import { Heading, Line } from "../dashboard.tsx";
import type { ChannelAccess } from "../types.ts";

export function People({ people, id }: { people: ChannelAccess; id: string }) {
  const channel = people.channel;
  const tokens = people.tokens.filter((token) => !token.revoked_at);
  const remove = (item: string, name: string, token: boolean) => {
    const key = token ? "developer-people-revoke" : "developer-people-remove";
    return (
      <Button
        label={t(key)}
        onClick={() =>
          change({
            title: t(key + "-title", { name }),
            detail: t(key + "-description"),
            label: t(key),
            submit: () => ({ view: token ? "revokeToken" : "uninvite", id, item, channel }),
          })
        }
      />
    );
  };
  return (
    <>
      <view class="items-center gap-3 px-3">
        <view class="grow min-w-0 text-body text-muted">{!people.invites.length && t("developer-people-nobody")}</view>
        <Button
          label={t("developer-invite")}
          onClick={() =>
            change({
              title: t("developer-people-invite-title", { channel }),
              detail: t("developer-people-invite-description"),
              label: t("developer-invite-send"),
              field: t("developer-people-email"),
              placeholder: t("developer-people-email-placeholder"),
              asks: (email) => t("developer-people-invite-approval", { email }),
              submit: (email) => ({ view: "ask", action: { type: "channel.invite", app: id, channel, email } }),
            })
          }
        />
      </view>
      {people.invites.map((invite) => (
        <Line
          title={invite.email}
          detail={t("developer-people-invited-by", { by: invite.invited_by, date: day(invite.created_at) })}
        >
          {remove(invite.id, invite.email, false)}
        </Line>
      ))}
      {!!tokens.length && <Heading title={t("developer-people-tokens")} />}
      {tokens.map((token) => (
        <Line
          title={token.name}
          detail={
            token.last_used_at
              ? t("developer-people-last-used", { date: day(token.last_used_at) })
              : t("developer-people-not-used")
          }
        >
          {remove(token.id, token.name, true)}
        </Line>
      ))}
    </>
  );
}
