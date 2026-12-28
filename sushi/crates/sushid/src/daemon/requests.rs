use std::io::{BufRead, BufReader, Write};
use std::os::unix::net::UnixStream;
use std::path::Path;
use std::time::Duration;

use rustix::net::sockopt::socket_peercred;
use sushi::config::Config;
use sushi::ipc::control::{Command, Mode};
use sushi::notice_file::NoticeFile;
use sushi::terminal::Terminal;

use crate::notice::{self, Shown};

use super::{Daemon, Phase, hints};

impl Daemon {
    pub(super) fn handle_commands(&mut self) {
        while let Ok((stream, _)) = self.listener.accept() {
            if !socket_peercred(&stream).is_ok_and(|peer| peer.uid.is_root()) {
                reply(stream, "Only root can control the splash");
                continue;
            }
            let _ = stream.set_nonblocking(false);
            let _ = stream.set_read_timeout(Some(Duration::from_secs(1)));
            let mut line = String::new();
            if BufReader::new(&stream).read_line(&mut line).is_err() {
                continue;
            }
            match Command::parse(&line) {
                Some(command) => self.handle(command, stream),
                None => reply(stream, "unknown command"),
            }
        }
    }

    fn handle(&mut self, command: Command, stream: UnixStream) {
        match command {
            Command::Deactivate => {
                self.deactivate();
                reply(stream, "ok");
            }
            Command::Quit => {
                self.leave_to_text();
                reply(stream, "ok");
            }
            Command::UpdateRoot(root) => self.enter_root_after_loading(root, Some(stream)),
            Command::LoadDrivers => self.load_drivers(stream),
            Command::Show(mode) => {
                self.activity.set_mode(mode, self.now());
                self.settle_loader(self.now());
                if mode == Mode::Shutdown
                    && matches!(self.phase, Phase::Waiting(_) | Phase::Holding)
                {
                    match Terminal::switch_to_unused() {
                        Ok(terminal) => self.terminal = Some(terminal),
                        Err(error) => eprintln!("Couldn't leave the desktop's console: {error}"),
                    }
                }
                self.reclaim();
                match self
                    .key_enrollment
                    .take()
                    .filter(|_| mode == Mode::Shutdown)
                {
                    Some(enrollment) => {
                        eprintln!("Explaining the key enrollment screen before restarting");
                        self.show_notice(notice::key_enrollment(&enrollment, stream))
                    }
                    None => reply(stream, "ok"),
                }
            }
            Command::Status => reply(stream, self.status()),
            Command::KeyEnrollmentNotice(enrollment) => {
                self.key_enrollment = enrollment;
                reply(stream, "ok");
            }
            Command::ShowNotice(path) if matches!(self.phase, Phase::Splash) => {
                match NoticeFile::load(&path) {
                    Ok(file) => {
                        eprintln!("Showing the notice in {}", path.display());
                        self.show_notice(Shown::counting_down(file, stream));
                    }
                    Err(error) => reply(
                        stream,
                        &format!("Couldn't read {}: {error}", path.display()),
                    ),
                }
            }
            Command::ShowNotice(_) => reply(stream, "The splash isn't on screen"),
            Command::ShowFailure(path) => self.show_failure(&path, stream),
            Command::Moving(name) => {
                self.activity.move_to(name, self.now());
                self.settle_loader(self.now());
                self.reclaim();
                reply(stream, "ok");
            }
            Command::Step { number, of } => {
                self.activity.set_step(number, of, self.now());
                reply(stream, "ok");
            }
            Command::Progress(percent) => {
                self.activity.set_progress(percent, self.now());
                reply(stream, "ok");
            }
        }
    }

    fn show_notice(&mut self, shown: Shown) {
        let now = self.now();
        self.take_terminal();
        if let Some(terminal) = &self.terminal {
            let _ = terminal.listen();
        }
        self.look.loader.fade_to(0.0, now);
        self.look.notice.fade_to(1.0, now);
        self.notice = Some(shown);
    }

    pub(super) fn dismiss_notice(&mut self, answer: &str) {
        let Some(mut shown) = self.notice.take() else {
            return;
        };
        let now = self.now();
        if let Some(terminal) = &self.terminal {
            terminal.stop_listening();
        }
        self.look.notice.fade_to(0.0, now);
        self.settle_loader(now);
        self.fading_notice = Some(shown.notice.clone());
        if let Some(stream) = shown.dismiss() {
            reply(stream, answer);
        }
    }

    fn status(&self) -> &'static str {
        match self.phase {
            Phase::Splash => "showing",
            Phase::Leaving => "leaving",
            Phase::Waiting(_) => "waiting",
            Phase::Holding => "holding",
        }
    }

    fn deactivate(&mut self) {
        if !matches!(self.phase, Phase::Splash) {
            return;
        }
        eprintln!("Handing the display over");
        let now = self.now();
        self.unlock = None;
        self.requests_unread = true;
        self.look.loader.fade_to(0.0, now);
        self.look.prompt.fade_to(0.0, now);
        self.phase = Phase::Leaving;
    }

    pub(super) fn reclaim(&mut self) {
        match std::mem::replace(&mut self.phase, Phase::Splash) {
            Phase::Splash => return,
            Phase::Leaving => {}
            Phase::Waiting(_) | Phase::Holding => {
                eprintln!("Taking the display back");
                self.previous = None;
                if let Some(screen) = self.screen.take() {
                    self.held = Some(screen.into_card());
                }
                if self.held.is_none() {
                    self.find_display();
                }
                self.retake();
            }
        }
        self.settle_loader(self.now());
    }

    pub(super) fn enter_root(&mut self, root: &Path) -> std::io::Result<()> {
        if self.root.as_deref() == Some(root) {
            return Ok(());
        }
        rustix::process::chroot(root)?;
        std::env::set_current_dir("/")?;
        self.root = Some(root.to_owned());
        let _ = self.events.follow_udev_only();
        self.config = Config::load();
        self.hints = hints(&self.config);
        eprintln!("Moved into {}", root.display());
        Ok(())
    }
}

pub(super) fn reply(mut stream: UnixStream, message: &str) {
    let _ = stream.write_all(format!("{message}\n").as_bytes());
}
