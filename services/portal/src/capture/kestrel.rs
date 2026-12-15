use std::env;
use std::ffi::OsString;
use std::path::{Path, PathBuf};

use gio::prelude::*;

use super::picker::Source;

const INSTALLED: &str = "/usr/libexec/kestrel-screencast";
const DEVELOPMENT: &str = "LUFT_PORTAL_SCREENCAST";

fn command(source: Option<&Source>, cursor: bool, mode: &[&str]) -> Vec<OsString> {
    let program = env::var_os(DEVELOPMENT).unwrap_or_else(|| INSTALLED.into());
    let target = match source {
        Some(Source::Display(name)) => vec!["--output".into(), name.into()],
        Some(Source::Window(identifier)) => vec!["--window".into(), identifier.into()],
        None => Vec::new(),
    };
    std::iter::once(program)
        .chain(target)
        .chain(cursor.then(|| "--cursor".into()))
        .chain(mode.iter().map(OsString::from))
        .collect()
}

pub struct Stream {
    pub process: gio::Subprocess,
    pub source: Source,
    pub node: u32,
    pub size: (i32, i32),
}

impl Stream {
    pub async fn start(source: Source, cursor: bool) -> anyhow::Result<Self> {
        let command = command(Some(&source), cursor, &["stream"]);
        let arguments: Vec<&std::ffi::OsStr> = command.iter().map(OsString::as_os_str).collect();
        let process = gio::Subprocess::newv(&arguments, gio::SubprocessFlags::STDOUT_PIPE)?;
        let stdout = process
            .stdout_pipe()
            .ok_or_else(|| anyhow::anyhow!("kestrel-screencast has no output"))?;
        let line = gio::DataInputStream::new(&stdout)
            .read_line_utf8_future(gio::glib::Priority::DEFAULT)
            .await?
            .ok_or_else(|| anyhow::anyhow!("kestrel-screencast stopped before streaming"))?;
        let mut numbers = line.split_whitespace().map(str::parse::<u32>);
        let (Some(Ok(node)), Some(Ok(width)), Some(Ok(height))) =
            (numbers.next(), numbers.next(), numbers.next())
        else {
            anyhow::bail!("kestrel-screencast said {line:?}");
        };
        Ok(Self {
            process,
            source,
            node,
            size: (width as i32, height as i32),
        })
    }
}

impl Drop for Stream {
    fn drop(&mut self) {
        self.process.force_exit();
    }
}

pub async fn screenshot(source: Option<&Source>, path: &Path) -> anyhow::Result<()> {
    let path = path.as_os_str();
    let command = command(source, false, &["screenshot"]);
    let mut arguments: Vec<&std::ffi::OsStr> = command.iter().map(OsString::as_os_str).collect();
    arguments.push(path);
    gio::Subprocess::newv(&arguments, gio::SubprocessFlags::NONE)?
        .wait_check_future()
        .await?;
    Ok(())
}

pub fn screenshot_path() -> anyhow::Result<PathBuf> {
    let folder = gio::glib::user_cache_dir()
        .join("luft-portal")
        .join("screenshots");
    std::fs::create_dir_all(&folder)?;
    let now = gio::glib::DateTime::now_local()?;
    let name = now.format("%Y-%m-%d %H-%M-%S")?;
    Ok(folder.join(format!("{name}.png")))
}
