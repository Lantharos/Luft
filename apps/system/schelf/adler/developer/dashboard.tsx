import { type Child, tw, copyText, open } from "@lantharos/adler";
import { Button, Icon, Spinner, t } from "@luft/porcelain";
import type {
  ChannelAccess,
  DashboardPublisher,
  Members,
  Namespaces,
  Project,
  PublisherDomain,
  ProjectTool,
  PublisherTools,
  Release,
  VerificationState,
} from "../../src/lib/developer/store.ts";
import { day } from "../store/data.ts";
import { resource } from "./resources.ts";
import { change, type Query } from "./change.tsx";
import { ReleasePage } from "./release.tsx";
import { ProjectPage, type ProjectTab } from "./project.tsx";

export interface DashboardPage extends Query {
  title: string;
  publisher?: DashboardPublisher;
  channels?: string[];
  previous?: string;
  latest?: boolean;
  tab?: ProjectTab;
}
export function Heading({ title }: { title: string }) {
  return <view class="text-lg font-semibold mt-3">{title}</view>;
}
export function Line({
  title,
  detail,
  onClick,
  children,
}: {
  title: string;
  detail?: string;
  onClick?: () => void;
  children?: Child;
}) {
  return (
    <view
      class="px-3 py-2.5 gap-3 rounded-xl items-center"
      style={onClick ? tw("hover:bg-hover") : undefined}
      accessibility={onClick ? { role: "button", label: title } : undefined}
      onClick={onClick}
    >
      <view class="flex-col grow min-w-0 gap-1">
        <view class="font-medium truncate">{title}</view>
        {detail && <view class="text-sm text-muted">{detail}</view>}
      </view>
      {children}
      {onClick && <Icon name="go-next" size={16} />}
    </view>
  );
}
export function Dashboard({ page, visit }: { page: DashboardPage; visit: (page: DashboardPage) => void }) {
  return (
    <view class="flex-col gap-2 pt-3">
      <Loaded page={page} render={(data) => render(page, data, visit)} />
    </view>
  );
}
export function Loaded({ page, render }: { page: Query; render: (data: unknown) => Child }) {
  const { content, problem, loading, refresh } = resource(page);
  return (
    <>
      {() =>
        problem() && (
          <view class="gap-3 items-center">
            <view class="text-sm text-muted grow min-w-0">{content() ? t("developer-offline-cached") : problem()}</view>
            <Button label={t("developer-try-again")} onClick={refresh} busy={loading} />
          </view>
        )
      }
      {() => {
        const response = content();
        if (response) return render(response.data);
        return () =>
          loading() && (
            <view class="justify-center pt-10">
              <Spinner />
            </view>
          );
      }}
    </>
  );
}
function render(page: DashboardPage, data: unknown, visit: (page: DashboardPage) => void) {
  const id = page.id!;
  const empty = <view class="text-muted px-3 py-4">{t("developer-nothing-yet")}</view>;
  if (Array.isArray(data) && !data.length) return empty;
  switch (page.view) {
    case "project":
      return <ProjectPage project={data as Project} page={page} visit={visit} />;
    case "release":
      return <ReleasePage page={page} release={data as Release} />;
    case "tools":
      return <Tools tools={data as PublisherTools} />;
    case "namespaces":
      return (data as Namespaces).map((item) => (
        <Line
          title={item.prefix}
          detail={t(item.verified ? "developer-verification-proven" : "developer-not-proven")}
        />
      ));
    case "verification": {
      const { verified, current } = data as VerificationState;
      return (
        <>
          <Line
            title={t(verified ? "developer-verification-verified" : "developer-verification-unverified", {
              publisher: page.publisher!.name,
            })}
            detail={current ? t("developer-verification-" + current.status) : undefined}
          >
            {page.publisher?.role === "owner" && (
              <Button
                label={t(
                  verified
                    ? "developer-verification-open-browser"
                    : current
                      ? "developer-verification-continue-browser"
                      : "developer-verification-start-browser",
                )}
                onClick={() => open("https://schelf.store/dashboard/settings/verification")}
              />
            )}
          </Line>
          <Line
            title={t("developer-verification-namespaces")}
            onClick={() => visit({ id, view: "namespaces", title: t("developer-verification-namespaces") })}
          />
          {current && (
            <>
              <Line title={current.legal_name} detail={current.reason ?? undefined} />
              {current.domains.map((domain) => (
                <Line title={domain.name} detail={domain.proof ?? undefined} />
              ))}
            </>
          )}
        </>
      );
    }
    case "domain":
      return (
        <Domain
          domain={data as PublisherDomain}
          project={false}
          id={id}
          manage={page.publisher?.role !== "developer"}
        />
      );
    case "members":
      return <Team team={data as Members} publisher={page.publisher!} />;
  }
}

export function Domain({
  domain,
  id,
  project,
  manage,
}: {
  domain: PublisherDomain;
  id: string;
  project: boolean;
  manage?: boolean;
}) {
  const check = t("developer-domain-check-again");
  return (
    <>
      <Line
        title={domain?.domain ?? t("developer-domain-default")}
        detail={domain ? t("developer-domain-" + domain.status) : undefined}
      >
        {domain && (
          <Button
            label={check}
            onClick={() =>
              change({
                title: domain.domain,
                label: check,
                submit: () => ({ view: project ? "checkProject" : "checkDomain", id }),
              })
            }
          />
        )}
        {manage && (
          <Button
            label={t(domain ? "developer-domain-stop" : "developer-domain-use")}
            onClick={() =>
              change({
                title: domain ? t("developer-domain-stop-using", { domain: domain.domain }) : t("developer-domain-use"),
                label: t("ui-dialog-done"),
                field: domain ? undefined : t("developer-page-domain"),
                submit: (value) => ({
                  view: "ask",
                  action: { type: "publisher.domain", publisher: id, domain: domain ? null : value },
                }),
              })
            }
          />
        )}
      </Line>
      {domain?.records.map((record) => (
        <Line title={record.type + " · " + record.name} detail={record.value}>
          <Button label={t("developer-domain-copy-value")} onClick={() => copyText(record.value)} />
        </Line>
      ))}
    </>
  );
}
function Team({ team, publisher }: { team: Members; publisher: DashboardPublisher }) {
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
                memberRole: true,
                label: t("developer-invite-send"),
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
export function Tools({ tools }: { tools: ProjectTool[] }) {
  return (
    <view class="flex-col bg-raised rounded-2xl p-1">
      {tools.map((tool) => (
        <Line
          title={tool.name}
          detail={"project_name" in tool ? tool.project_name + " · " + tool.address : tool.address}
        >
          <Button label={t("developer-tools-copy-install")} onClick={() => copyText(tool.install)} />
          <Button label={t("developer-tools-copy-schelf")} onClick={() => copyText(tool.add)} />
        </Line>
      ))}
    </view>
  );
}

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
        <view class="grow min-w-0 text-sm text-muted">{!people.invites.length && t("developer-people-nobody")}</view>
        <Button
          label={t("developer-invite")}
          onClick={() =>
            change({
              title: t("developer-people-invite-title", { channel }),
              detail: t("developer-people-invite-description"),
              label: t("developer-invite-send"),
              field: t("developer-people-email"),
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
