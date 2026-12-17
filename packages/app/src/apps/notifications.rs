const RULES_SCHEMA: &str = "com.lantharos.kestrel.notifications.application";
const RULES_PATH: &str = "/com/lantharos/kestrel/notifications/application";

pub fn child_of(desktop: &str) -> String {
    let id = desktop.strip_suffix(".desktop").unwrap_or(desktop);
    let mut child = String::with_capacity(id.len());
    for character in id.to_lowercase().chars() {
        let character = if character.is_ascii_alphanumeric() || character == '-' {
            character
        } else {
            '-'
        };
        if !(character == '-' && child.ends_with('-')) {
            child.push(character);
        }
    }
    child
}

pub fn rules_for(child: &str) -> gio::Settings {
    gio::Settings::with_path(RULES_SCHEMA, &format!("{RULES_PATH}/{child}/"))
}

#[cfg(test)]
mod tests {
    use super::child_of;

    #[test]
    fn files_apps_under_the_name_kestrel_gives_them() {
        assert_eq!(child_of("org.mozilla.Firefox"), "org-mozilla-firefox");
        assert_eq!(
            child_of("com.lantharos.terminal__beta"),
            "com-lantharos-terminal-beta"
        );
    }
}
