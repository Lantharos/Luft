import { copyText, createTask } from "@lantharos/adler";
import { ago, Button, t } from "@lantharos/kontur";
import { askApproval, checkPublisherDomain, type Answer, type Domain as DomainState } from "../../commands.ts";
import { answered, askAgain } from "../answers.ts";
import { change } from "../change.tsx";
import { Line } from "../dashboard.tsx";

const DOMAIN = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.){2,}[a-z]{2,63}$/i;

function CheckAgain({ check }: { check: () => Promise<Answer<null>> }) {
  const checking = createTask(async () => {
    await answered(check());
    askAgain();
  });
  return (
    <Button label={t("developer-domain-check-again")} busy={checking.busy} onClick={() => void checking.run()} />
  );
}

/** A domain, and what its name servers have to say for it to work. */
export function DomainRecords({ domain, check }: { domain: DomainState; check?: () => Promise<Answer<null>> }) {
  const checked =
    domain.checked_at && t("developer-domain-checked", { when: ago(Date.parse(domain.checked_at) / 1000) });
  return (
    <>
      <Line title={domain.domain} detail={[domain.waiting, checked].filter(Boolean).join(" · ")}>
        {(domain.status !== "proving" || !domain.waiting) && (
          <view class="text-body text-muted">{t(`developer-domain-${domain.status}`)}</view>
        )}
        {check && domain.status !== "active" && <CheckAgain check={check} />}
      </Line>
      {domain.records.map(({ type, name, value }) => (
        <Line title={t("developer-domain-record", { type, name })} detail={value}>
          <Button label={t("developer-domain-copy-value")} onClick={() => copyText(value)} />
        </Line>
      ))}
    </>
  );
}

export function Domain({ domain, id, manage }: { domain: DomainState | null; id: string; manage: boolean }) {
  const ask = (domain: string | null) => askApproval({ type: "publisher.domain", publisher: id, domain });
  const choose = () =>
    change({
      title: t("developer-domain-dialog-title"),
      detail: t("developer-domain-dialog-description"),
      field: t("developer-domain-field"),
      placeholder: t("developer-domain-placeholder"),
      valid: (value) => DOMAIN.test(value),
      label: t("developer-domain-continue"),
      asks: (value) => t("developer-domain-serve", { domain: value.toLowerCase() }),
      submit: (value) => ask(value.toLowerCase()),
    });
  const stop = (domain: string) =>
    change({
      title: t("developer-domain-stop-using", { domain }),
      label: t("developer-domain-stop"),
      asks: () => t("developer-domain-stop-serving"),
      submit: () => ask(null),
    });
  return (
    <view class="flex-col bg-raised rounded-group p-1">
      {domain ? (
        <>
          <DomainRecords domain={domain} check={manage ? () => checkPublisherDomain(id) : undefined} />
          {manage && (
            <Line title={t("developer-domain-stop-using", { domain: domain.domain })}>
              <Button label={t("developer-domain-stop")} onClick={() => stop(domain.domain)} />
            </Line>
          )}
        </>
      ) : (
        <Line title={t("developer-domain-default")}>
          {manage && <Button label={t("developer-domain-use")} onClick={choose} />}
        </Line>
      )}
    </view>
  );
}
