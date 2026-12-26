use anyhow::{Result, bail};
use percent_encoding::percent_decode_str;
use url::Url;

use super::super::http::{Auth, send};
use super::xml::{Found, multistatus, propfind};
use crate::bus::Error;

const PRINCIPAL: &str = "<d:current-user-principal/><c:calendar-home-set/><c:calendar-user-address-set/><d:resourcetype/>";
const CALENDAR: &str = "<d:displayname/><d:resourcetype/><c:supported-calendar-component-set/><a:calendar-color/><d:current-user-privilege-set/>";

/// A calendar a CalDAV server offers.
pub struct Offered {
    pub url: Url,
    pub title: String,
    pub color: Option<String>,
    pub writable: bool,
    /// What its events call the person it belongs to, in lower case.
    pub addresses: Vec<String>,
}

fn not_calendars() -> Error {
    Error::NotCalendar("The server isn't a calendar server.".to_owned())
}

/// The e-mail addresses in a server's address, such as the account in Google's.
fn named_in(url: &Url) -> impl Iterator<Item = String> {
    url.path_segments()
        .into_iter()
        .flatten()
        .filter_map(|segment| percent_decode_str(segment).decode_utf8().ok())
        .filter(|segment| segment.contains('@'))
        .map(|address| format!("mailto:{}", address.to_lowercase()))
}

fn ask(url: &Url, auth: &Auth, depth: &str, props: &str) -> Result<(Url, Vec<Found>)> {
    let answer = send(
        "PROPFIND",
        url,
        auth,
        &[
            ("Depth", depth),
            ("Content-Type", "application/xml; charset=utf-8"),
        ],
        Some(&propfind(props)),
    )?;
    if answer.status != 207 {
        answer.successful("looking for calendars")?;
        bail!(not_calendars());
    }
    Ok((answer.url, multistatus(&answer.body)?))
}

fn offered(base: &Url, found: Found, person: &[String]) -> Option<Offered> {
    if !found.calendar || !found.holds_events {
        return None;
    }
    let url = base.join(&found.href).ok()?;
    Some(Offered {
        addresses: person.iter().cloned().chain(named_in(&url)).collect(),
        url,
        title: found.name.unwrap_or_else(|| {
            found
                .href
                .trim_end_matches('/')
                .rsplit('/')
                .next()
                .unwrap_or_default()
                .to_owned()
        }),
        color: found.color,
        writable: found.writable,
    })
}

fn first(base: Url, found: Vec<Found>) -> Result<(Url, Found)> {
    match found.into_iter().next() {
        Some(first) => Ok((base, first)),
        None => bail!(not_calendars()),
    }
}

/// Finds the calendars behind a server's address: the address of a calendar
/// itself, of the account, or of the server, through `/.well-known/caldav`.
pub fn calendars(address: &Url, auth: &Auth) -> Result<Vec<Offered>> {
    let well_known = address.join("/.well-known/caldav")?;
    let (base, found) = match ask(address, auth, "0", PRINCIPAL) {
        Ok(answer) => answer,
        Err(_) if address.path() != well_known.path() => ask(&well_known, auth, "0", PRINCIPAL)?,
        Err(error) => return Err(error),
    };
    let (base, asked) = first(base, found)?;
    let principal = asked
        .principal
        .as_deref()
        .filter(|_| asked.addresses.is_empty())
        .map(|principal| {
            let (base, found) = ask(&base.join(principal)?, auth, "0", PRINCIPAL)?;
            first(base, found)
        })
        .transpose();
    let mut person: Vec<String> = match auth {
        Auth::Basic { user, .. } if user.contains('@') => {
            vec![format!("mailto:{}", user.to_lowercase())]
        }
        _ => Vec::new(),
    };
    person.extend(named_in(address));
    person.extend(asked.addresses.iter().cloned());
    if let Ok(Some((_, principal))) = &principal {
        person.extend(principal.addresses.iter().cloned());
    }
    let (home, depth) = if asked.calendar {
        (base, "0")
    } else if let Some(home) = &asked.home {
        (base.join(home)?, "1")
    } else {
        match principal? {
            Some((
                base,
                Found {
                    home: Some(home), ..
                },
            )) => (base.join(&home)?, "1"),
            _ => bail!(not_calendars()),
        }
    };
    let (base, found) = ask(&home, auth, depth, CALENDAR)?;
    Ok(found
        .into_iter()
        .filter_map(|found| offered(&base, found, &person))
        .collect())
}

/// Whether events in the calendar at `collection` can still be changed.
pub fn writable(collection: &Url, auth: &Auth) -> Result<bool> {
    let (base, found) = ask(collection, auth, "0", "<d:current-user-privilege-set/>")?;
    Ok(first(base, found)?.1.writable)
}
