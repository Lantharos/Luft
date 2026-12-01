use luft_policy::{Erasing, Policy};

/// AccountsService asks for this one permission to add, remove and change other people's
/// accounts, administrators among them.
const ADMINISTRATION: &str = "org.freedesktop.accounts.user-administration";
const ERASE: &str = "com.lantharos.installer.erase";
const TIME_ZONE: &str = "org.freedesktop.timedate1.set-timezone";
const LANGUAGE: &str = "org.freedesktop.locale1.set-locale";
const DRIVES: &str = "org.freedesktop.udisks2.";

fn rule(action: &str, result: &str) -> String {
    format!(
        "polkit.addRule(function (action, subject) {{\n    if (action.id == \"{action}\" && subject.user != \"root\") {{\n        return polkit.Result.{result};\n    }}\n}});\n"
    )
}

/// Keeps the kiosk from USB drives and every other drive: nobody at a kiosk mounts, unlocks or
/// formats one.
fn kiosk_drives(account: &str) -> String {
    let account = serde_json::to_string(account).expect("a name serializes");
    format!(
        "polkit.addRule(function (action, subject) {{\n    if (action.id.indexOf(\"{DRIVES}\") == 0 && subject.user == {account}) {{\n        return polkit.Result.NO;\n    }}\n}});\n"
    )
}

/// The polkit rules that keep people from what the policy takes away, or none while it takes
/// nothing away there.
pub fn rules(policy: &Policy) -> Option<String> {
    let accounts = &policy.accounts;
    let erase = match policy.erase.allowed {
        Some(Erasing::Everyone) => Some("AUTH_SELF"),
        Some(Erasing::NoOne) => Some("NO"),
        Some(Erasing::Administrators) | None => None,
    };
    let rules: String = [
        (!accounts.add || !accounts.administrators).then(|| rule(ADMINISTRATION, "NO")),
        erase.map(|result| rule(ERASE, result)),
        policy
            .region
            .time_zone
            .as_ref()
            .map(|_| rule(TIME_ZONE, "NO")),
        policy
            .region
            .language
            .as_ref()
            .map(|_| rule(LANGUAGE, "NO")),
        policy
            .kiosk
            .running()
            .map(|(account, _)| kiosk_drives(account)),
    ]
    .into_iter()
    .flatten()
    .collect();
    (!rules.is_empty()).then_some(rules)
}

#[cfg(test)]
mod tests {
    use luft_policy::{ErasePolicy, RegionPolicy};

    use super::*;

    #[test]
    fn writes_a_rule_for_each_thing_taken_away() {
        assert_eq!(rules(&Policy::default()), None);
        let written = rules(&Policy {
            erase: ErasePolicy {
                allowed: Some(Erasing::NoOne),
            },
            region: RegionPolicy {
                time_zone: Some("Europe/Tirane".into()),
                language: None,
            },
            ..Policy::default()
        })
        .unwrap();
        assert_eq!(written, rule(ERASE, "NO") + &rule(TIME_ZONE, "NO"));
    }
}
