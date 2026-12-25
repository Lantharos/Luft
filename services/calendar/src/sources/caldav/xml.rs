use anyhow::{Context, Result};
use roxmltree::{Document, Node};

const DAV: &str = "DAV:";
const CALDAV: &str = "urn:ietf:params:xml:ns:caldav";
const SERVER: &str = "http://calendarserver.org/ns/";
const APPLE: &str = "http://apple.com/ns/ical/";

/// What a server said about one thing in a `multistatus` answer.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct Found {
    pub href: String,
    pub name: Option<String>,
    pub color: Option<String>,
    pub tag: Option<String>,
    pub etag: Option<String>,
    pub data: Option<String>,
    pub principal: Option<String>,
    /// What events call the person signed in, such as `mailto:ada@example.com`.
    pub addresses: Vec<String>,
    pub home: Option<String>,
    pub calendar: bool,
    pub holds_events: bool,
    pub writable: bool,
}

fn is(node: &Node, namespace: &str, name: &str) -> bool {
    node.is_element()
        && node.tag_name().namespace() == Some(namespace)
        && node.tag_name().name() == name
}

fn child<'a, 'input>(
    node: &Node<'a, 'input>,
    namespace: &str,
    name: &str,
) -> Option<Node<'a, 'input>> {
    node.children().find(|child| is(child, namespace, name))
}

fn text(node: &Node) -> Option<String> {
    let text: String = node
        .descendants()
        .filter(Node::is_text)
        .filter_map(|text| text.text())
        .collect();
    Some(text.trim().to_owned()).filter(|text| !text.is_empty())
}

fn href(node: &Node) -> Option<String> {
    child(node, DAV, "href").and_then(|href| text(&href))
}

fn read_prop(found: &mut Found, prop: &Node) {
    for value in prop.children().filter(Node::is_element) {
        let (namespace, name) = (
            value.tag_name().namespace().unwrap_or_default(),
            value.tag_name().name(),
        );
        match (namespace, name) {
            (DAV, "displayname") => found.name = text(&value),
            (DAV, "getetag") => found.etag = text(&value),
            (DAV, "sync-token") => found.tag = found.tag.take().or_else(|| text(&value)),
            (SERVER, "getctag") => found.tag = text(&value),
            (DAV, "current-user-principal") => found.principal = href(&value),
            (CALDAV, "calendar-user-address-set") => {
                found.addresses = value
                    .children()
                    .filter(|child| is(child, DAV, "href"))
                    .filter_map(|address| text(&address))
                    .map(|address| address.to_lowercase())
                    .collect();
            }
            (CALDAV, "calendar-home-set") => found.home = href(&value),
            (CALDAV, "calendar-data") => found.data = text(&value),
            (APPLE, "calendar-color") => found.color = text(&value),
            (DAV, "resourcetype") => found.calendar = child(&value, CALDAV, "calendar").is_some(),
            (CALDAV, "supported-calendar-component-set") => {
                found.holds_events = value.children().any(|component| {
                    is(&component, CALDAV, "comp") && component.attribute("name") == Some("VEVENT")
                });
            }
            (DAV, "current-user-privilege-set") => {
                found.writable = value.descendants().any(|privilege| {
                    is(&privilege, DAV, "write")
                        || is(&privilege, DAV, "write-content")
                        || is(&privilege, DAV, "all")
                });
            }
            _ => {}
        }
    }
}

/// Every response in a `multistatus` answer, with the properties it had.
pub fn multistatus(body: &str) -> Result<Vec<Found>> {
    let document = Document::parse(body).context("The server's answer isn't readable")?;
    let mut all = Vec::new();
    for response in document
        .descendants()
        .filter(|node| is(node, DAV, "response"))
    {
        let Some(href) = href(&response) else {
            continue;
        };
        let mut found = Found {
            href,
            holds_events: true,
            writable: true,
            ..Found::default()
        };
        for propstat in response.children().filter(|node| is(node, DAV, "propstat")) {
            let succeeded = child(&propstat, DAV, "status")
                .and_then(|status| text(&status))
                .is_none_or(|status| status.contains(" 200"));
            if let (true, Some(prop)) = (succeeded, child(&propstat, DAV, "prop")) {
                read_prop(&mut found, &prop);
            }
        }
        all.push(found);
    }
    Ok(all)
}

pub fn propfind(props: &str) -> String {
    format!(
        r#"<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:cs="http://calendarserver.org/ns/" xmlns:a="http://apple.com/ns/ical/"><d:prop>{props}</d:prop></d:propfind>"#
    )
}

pub fn events_since(start: &str) -> String {
    format!(
        r#"<?xml version="1.0" encoding="utf-8"?><c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><d:getetag/></d:prop><c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT"><c:time-range start="{start}"/></c:comp-filter></c:comp-filter></c:filter></c:calendar-query>"#
    )
}

pub fn multiget(hrefs: &[String]) -> String {
    let hrefs: String = hrefs
        .iter()
        .map(|href| format!("<d:href>{}</d:href>", escape(href)))
        .collect();
    format!(
        r#"<?xml version="1.0" encoding="utf-8"?><c:calendar-multiget xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><d:getetag/><c:calendar-data/></d:prop>{hrefs}</c:calendar-multiget>"#
    )
}

fn escape(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
}

#[cfg(test)]
mod tests {
    use super::multistatus;

    #[test]
    fn calendars_and_their_properties_are_read() {
        let answer = r#"<?xml version="1.0"?>
<multistatus xmlns="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav" xmlns:CS="http://calendarserver.org/ns/" xmlns:ICAL="http://apple.com/ns/ical/">
  <response><href>/ada/work/</href>
    <propstat><prop>
      <displayname>Work</displayname>
      <resourcetype><collection/><C:calendar/></resourcetype>
      <C:supported-calendar-component-set><C:comp name="VEVENT"/></C:supported-calendar-component-set>
      <ICAL:calendar-color>#FF2968FF</ICAL:calendar-color>
      <CS:getctag>"42"</CS:getctag>
      <current-user-privilege-set><privilege><read/></privilege></current-user-privilege-set>
    </prop><status>HTTP/1.1 200 OK</status></propstat>
    <propstat><prop><sync-token/></prop><status>HTTP/1.1 404 Not Found</status></propstat>
  </response>
  <response><href>/ada/tasks/</href>
    <propstat><prop>
      <resourcetype><collection/><C:calendar/></resourcetype>
      <C:supported-calendar-component-set><C:comp name="VTODO"/></C:supported-calendar-component-set>
    </prop><status>HTTP/1.1 200 OK</status></propstat>
  </response>
</multistatus>"#;
        let found = multistatus(answer).unwrap();
        assert_eq!(found[0].name.as_deref(), Some("Work"));
        assert!(found[0].calendar && found[0].holds_events && !found[0].writable);
        assert_eq!(found[0].tag.as_deref(), Some("\"42\""));
        assert_eq!(found[0].color.as_deref(), Some("#FF2968FF"));
        assert!(found[1].calendar && !found[1].holds_events);
    }
}
