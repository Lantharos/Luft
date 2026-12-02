use anyhow::{Result, bail};
use url::Url;

use super::super::http::{Auth, send};
use super::xml::{Found, multistatus, propfind};

const PRINCIPAL: &str = "<d:current-user-principal/><c:calendar-home-set/><d:resourcetype/>";
const CALENDAR: &str = "<d:displayname/><d:resourcetype/><c:supported-calendar-component-set/><a:calendar-color/><d:current-user-privilege-set/>";

/// A calendar a CalDAV server offers.
pub struct Offered {
    pub url: Url,
    pub title: String,
    pub color: Option<String>,
    pub writable: bool,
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
        bail!("The server isn't a calendar server");
    }
    Ok((answer.url, multistatus(&answer.body)?))
}

fn offered(base: &Url, found: Found) -> Option<Offered> {
    if !found.calendar || !found.holds_events {
        return None;
    }
    Some(Offered {
        url: base.join(&found.href).ok()?,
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

/// Finds the calendars behind a server's address: the address of a calendar
/// itself, of the account, or of the server, through `/.well-known/caldav`.
pub fn calendars(address: &Url, auth: &Auth) -> Result<Vec<Offered>> {
    let well_known = address.join("/.well-known/caldav")?;
    let (base, found) = match ask(address, auth, "0", PRINCIPAL) {
        Ok(answer) => answer,
        Err(_) if address.path() != well_known.path() => ask(&well_known, auth, "0", PRINCIPAL)?,
        Err(error) => return Err(error),
    };
    let Some(first) = found.into_iter().next() else {
        bail!("The server isn't a calendar server");
    };
    if first.calendar {
        let (base, found) = ask(&base, auth, "0", CALENDAR)?;
        return Ok(found
            .into_iter()
            .filter_map(|found| offered(&base, found))
            .collect());
    }
    let home = match (first.home, first.principal) {
        (Some(home), _) => base.join(&home)?,
        (None, Some(principal)) => {
            let (base, found) = ask(&base.join(&principal)?, auth, "0", PRINCIPAL)?;
            match found.into_iter().find_map(|found| found.home) {
                Some(home) => base.join(&home)?,
                None => bail!("The server didn't say where your calendars are"),
            }
        }
        (None, None) => bail!("The server didn't say where your calendars are"),
    };
    let (base, found) = ask(&home, auth, "1", CALENDAR)?;
    Ok(found
        .into_iter()
        .filter_map(|found| offered(&base, found))
        .collect())
}
