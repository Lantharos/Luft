use std::collections::BTreeMap;
use std::sync::{Arc, Mutex, MutexGuard};

use roxmltree::Document;
use url::Url;

use super::{Answer, Request, serve};

const PERSON: &str = "/ada/";

type Meanwhile = Box<dyn FnOnce(&mut Shelves) + Send>;

/// What the stand-in holds and how it behaves.
#[derive(Default)]
pub struct Shelves {
    /// Files by their path, with how often each was written.
    pub files: BTreeMap<String, (u32, String)>,
    pub log: Vec<String>,
    /// Calendars whose events can't be changed.
    pub read_only: Vec<String>,
    /// Refuses every change without saying the calendar is read-only.
    pub refuses_changes: bool,
    /// Doesn't let this sign-in see calendars at all.
    pub refuses_everything: bool,
    pub moves_files: bool,
    /// What someone else does right before the next change arrives.
    pub meanwhile: Option<Meanwhile>,
}

impl Shelves {
    pub fn write(&mut self, path: &str, text: &str) {
        let file = self.files.entry(path.to_owned()).or_default();
        *file = (file.0 + 1, text.to_owned());
    }

    pub fn text(&self, path: &str) -> &str {
        &self.files[path].1
    }

    fn etag(&self, path: &str) -> Option<String> {
        self.files
            .get(path)
            .map(|(version, _)| format!("\"{version}\""))
    }

    fn may_change(&self, path: &str) -> bool {
        !self.refuses_changes
            && !self
                .read_only
                .iter()
                .any(|calendar| path.starts_with(calendar))
    }

    fn calendar(&self, path: &str) -> String {
        let privilege = if self.read_only.iter().any(|calendar| calendar == path) {
            "read"
        } else {
            "write"
        };
        response(
            path,
            &format!(
                "<displayname>{path}</displayname><resourcetype><collection/><C:calendar/></resourcetype><current-user-privilege-set><privilege><{privilege}/></privilege></current-user-privilege-set>"
            ),
        )
    }

    fn propfind(&self, request: &Request) -> String {
        match (request.path.as_str(), request.headers["depth"].as_str()) {
            (PERSON, "0") => response(
                PERSON,
                &format!(
                    "<current-user-principal><href>{PERSON}</href></current-user-principal><C:calendar-home-set><href>{PERSON}</href></C:calendar-home-set><C:calendar-user-address-set><href>mailto:Ada@example.com</href></C:calendar-user-address-set>"
                ),
            ),
            (PERSON, _) => ["/ada/work/", "/ada/home/"]
                .iter()
                .map(|path| self.calendar(path))
                .collect(),
            (path, _) => self.calendar(path),
        }
    }

    fn report(&self, request: &Request) -> String {
        let query = Document::parse(&request.body).unwrap();
        let wanted: Vec<&str> = query
            .descendants()
            .filter(|node| node.tag_name().name() == "href")
            .filter_map(|href| href.text())
            .collect();
        if wanted.is_empty() {
            return self
                .files
                .keys()
                .filter(|path| path.starts_with(&request.path))
                .map(|path| {
                    response(
                        path,
                        &format!("<getetag>{}</getetag>", self.etag(path).unwrap()),
                    )
                })
                .collect();
        }
        wanted
            .iter()
            .map(|path| match self.files.get(*path) {
                Some((version, text)) => response(
                    path,
                    &format!("<getetag>\"{version}\"</getetag><C:calendar-data><![CDATA[{text}]]></C:calendar-data>"),
                ),
                None => format!(
                    "<response><href>{path}</href><status>HTTP/1.1 404 Not Found</status></response>"
                ),
            })
            .collect()
    }

    fn change(&mut self, request: &Request) -> Answer {
        let path = request.path.as_str();
        if let Some(meanwhile) = self.meanwhile.take() {
            meanwhile(self);
        }
        if !self.may_change(path) {
            return Answer::status(403);
        }
        let expected = request.headers.get("if-match");
        if expected.is_some() && expected != self.etag(path).as_ref() {
            return Answer::status(412);
        }
        match request.method.as_str() {
            "PUT" => {
                let is_new = !self.files.contains_key(path);
                self.write(path, &request.body);
                Answer::status(if is_new { 201 } else { 204 })
            }
            "DELETE" => Answer::status(if self.files.remove(path).is_some() {
                204
            } else {
                404
            }),
            "MOVE" if self.moves_files => {
                let to = Url::parse(&request.headers["destination"]).unwrap();
                let (_, text) = self.files.remove(path).unwrap();
                self.write(to.path(), &text);
                Answer::status(201)
            }
            _ => Answer::status(405),
        }
    }
}

fn response(path: &str, properties: &str) -> String {
    format!(
        "<response><href>{path}</href><propstat><prop>{properties}</prop><status>HTTP/1.1 200 OK</status></propstat></response>"
    )
}

/// A calendar server on this computer with the calendars `/ada/work/` and
/// `/ada/home/`.
#[derive(Clone)]
pub struct Caldav {
    pub address: Url,
    shelves: Arc<Mutex<Shelves>>,
}

impl Caldav {
    pub fn start() -> Self {
        let shelves = Arc::new(Mutex::new(Shelves::default()));
        let own = shelves.clone();
        let address = serve(move |request| {
            let mut shelves = own.lock().unwrap();
            shelves
                .log
                .push(format!("{} {}", request.method, request.path));
            if shelves.refuses_everything {
                return Answer::status(403);
            }
            let found = match request.method.as_str() {
                "PROPFIND" => shelves.propfind(&request),
                "REPORT" => shelves.report(&request),
                _ => return shelves.change(&request),
            };
            Answer::with(
                207,
                format!(
                    "<multistatus xmlns=\"DAV:\" xmlns:C=\"urn:ietf:params:xml:ns:caldav\">{found}</multistatus>"
                ),
            )
        });
        Self {
            address: address.join(PERSON).unwrap(),
            shelves,
        }
    }

    pub fn shelves(&self) -> MutexGuard<'_, Shelves> {
        self.shelves.lock().unwrap()
    }
}
