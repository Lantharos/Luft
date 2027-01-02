import { Button, t } from "@lantharos/kontur";
import { day } from "../../store/data.ts";
import { change } from "../change.tsx";
import { Line } from "../dashboard.tsx";
import type { DashboardPublisher, Members } from "../types.ts";

export function Team({ team, publisher }: { team: Members; publisher: DashboardPublisher }) {
  const manage = publisher.role !== "developer";
  const id = publisher.id;
  return (
    <>
      {manage && (
        <view>
          <Button
            label={t("developer-invite")}
            onClick={() =>
              change({
                title: t("developer-members-invite-title", { publisher: publisher.name }),
                field: t("developer-members-who"),
                placeholder: t("developer-members-who-placeholder"),
                memberRole: true,
                label: t("developer-invite-send"),
                asks: (who) => t("developer-members-invite-approval", { who }),
                submit: (value, role) => ({
                  view: "ask",
                  action: {
                    type: "member.invite",
                    publisher: id,
                    role,
                    to:
                      value.includes("@") && !value.startsWith("@")
                        ? { email: value }
                        : { github: value.replace(/^@/, "") },
                  },
                }),
              })
            }
          />
        </view>
      )}
      {team.members.map((member) => {
        const role = member.role === "admin" ? "developer" : "admin";
        const user = member.user_id;
        const name = member.name;
        return (
          <Line
            title={name}
            detail={
              t("developer-members-since", { email: member.email, date: day(member.joined_at) }) +
              " · " +
              t("developer-role-" + member.role)
            }
          >
            {manage && member.role !== "owner" && (
              <>
                <Button
                  label={t("developer-members-make", { role })}
                  onClick={() =>
                    change({
                      title: t("developer-members-make-approval", { role, name }),
                      label: t("developer-members-make", { role }),
                      submit: () => ({ view: "ask", action: { type: "member.role", publisher: id, user, role } }),
                    })
                  }
                />
                <Button
                  label={t("developer-members-remove")}
                  onClick={() =>
                    change({
                      title: t("developer-members-remove-approval", { name }),
                      label: t("developer-members-remove"),
                      submit: () => ({ view: "ask", action: { type: "member.remove", publisher: id, user } }),
                    })
                  }
                />
              </>
            )}
          </Line>
        );
      })}
      {team.invites.map((invite) => {
        const who = invite.email ?? "@" + invite.github;
        return (
          <Line
            title={who}
            detail={t(invite.invited_by ? "developer-members-invite-facts-by" : "developer-members-invite-facts", {
              role: t("developer-role-" + invite.role),
              date: day(invite.expires_at),
              by: invite.invited_by ?? "",
            })}
          >
            {manage && (
              <Button
                label={t("developer-members-take-back")}
                onClick={() =>
                  change({
                    title: t("developer-members-take-back-title", { who }),
                    detail: t("developer-members-take-back-description"),
                    label: t("developer-members-take-back"),
                    submit: () => ({ view: "revokeMember", id, item: invite.id }),
                  })
                }
              />
            )}
          </Line>
        );
      })}
    </>
  );
}
