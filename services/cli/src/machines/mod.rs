//! `luft machines`: the virtual machines Luft's machines service runs. An
//! agent's own machines are its to drive; doing anything to yours waits for
//! you to approve it on the screen.

pub mod agent;
mod calls;
mod limits;

use std::io::IsTerminal;
use std::os::fd::AsFd;
use std::path::Path;

use luft_machines::client;
use luft_machines::types::{Button, Change, Command, Kind, Machine, NewMachine, Origin, State};

pub use calls::{failure, resolve, reviewed};

use crate::bus::block_on;
use crate::cli::{MachineKind, MachinesAction, MouseButton, Switch};
use crate::failure::{Failure, Outcome};
use crate::output::{Output, bytes, table};

fn state(machine: &Machine) -> String {
    let state = match machine.state {
        State::Preparing => match &machine.preparing {
            Some(preparing) => format!("{:?}", preparing.step).to_lowercase(),
            None => "preparing".to_owned(),
        },
        other => format!("{other:?}").to_lowercase(),
    };
    match &machine.problem {
        Some(problem) => format!("{state} ({problem})"),
        None => state,
    }
}

fn owner(machine: &Machine) -> String {
    match &machine.origin {
        Origin::You => "you".to_owned(),
        Origin::Agent { name } => name.clone(),
    }
}

fn listed(machines: &[Machine]) -> String {
    machines
        .iter()
        .map(|machine| {
            let mut line = format!(
                "{}  {}  {}  {}, {}, {} of {}",
                machine.id,
                machine.name,
                state(machine),
                owner(machine),
                limits::described(machine),
                bytes(machine.disk.used),
                bytes(machine.disk.size),
            );
            if let Some(usage) = limits::usage(machine) {
                line.push_str(&format!("\n    {usage}"));
            }
            if let Some(activity) = &machine.activity {
                line.push_str(&format!("\n    running {activity}"));
            }
            line.push('\n');
            line
        })
        .collect()
}

fn described(machine: &Machine) -> String {
    let mut rows = vec![
        ("id", machine.id.clone()),
        ("name", machine.name.clone()),
        ("state", state(machine)),
        ("belongs to", owner(machine)),
        ("ready", machine.ready.to_string()),
        ("limits", limits::described(machine)),
    ];
    if let Some(usage) = limits::usage(machine) {
        rows.push(("usage", usage));
    }
    if let Some(account) = &machine.account {
        rows.push((
            "account",
            format!("{} / {}", account.user, account.password),
        ));
    }
    table(rows.iter().map(|(name, value)| (*name, value.clone())))
}

fn create(new: NewMachine, start: bool, output: Output) -> Outcome {
    block_on(async {
        let id = client::create(&new).await.map_err(failure)?;
        if start {
            client::start(&id).await.map_err(failure)?;
            client::wait_ready(&id).await.map_err(failure)?;
        }
        let machine = client::machine(&id).await.map_err(failure)?;
        output.show(&machine, || described(&machine))
    })?
}

fn copy(from: &str, to: &str) -> Outcome {
    let remote = |side: &str| {
        side.split_once(":/")
            .filter(|(machine, _)| !machine.is_empty() && !machine.contains('/'))
            .map(|(machine, path)| (machine.to_owned(), format!("/{path}")))
    };
    block_on(async {
        match (remote(from), remote(to)) {
            (None, Some((machine, path))) => {
                let id = resolve(&machine).await?;
                let source = std::fs::File::open(from)?;
                let mode =
                    std::os::unix::fs::PermissionsExt::mode(&source.metadata()?.permissions())
                        & 0o7777;
                reviewed(&id, luft_machines::types::Action::Run, &path, || {
                    client::copy_in(&id, source.as_fd(), &path, mode)
                })
                .await
            }
            (Some((machine, path)), None) => {
                let id = resolve(&machine).await?;
                let target = std::fs::File::create(to)?;
                reviewed(&id, luft_machines::types::Action::Run, &path, || {
                    client::copy_out(&id, &path, target.as_fd())
                })
                .await
            }
            _ => Err(Failure::invalid(
                "Name the machine on one side, as MACHINE:/path.",
            )),
        }
    })?
}

fn exec(machine: &str, command: Command) -> Outcome {
    let code = block_on(async {
        let id = resolve(machine).await?;
        let null = std::fs::File::open("/dev/null")?;
        let (stdin, stdout, stderr) = (std::io::stdin(), std::io::stdout(), std::io::stderr());
        let input = if stdin.is_terminal() {
            null.as_fd()
        } else {
            stdin.as_fd()
        };
        reviewed(
            &id,
            luft_machines::types::Action::Run,
            &command.line(),
            || client::run(&id, &command, input, stdout.as_fd(), stderr.as_fd()),
        )
        .await
    })??;
    if code != 0 {
        std::process::exit(code);
    }
    Ok(())
}

pub fn run(action: MachinesAction, output: Output) -> Outcome {
    use luft_machines::types::Action;
    match action {
        MachinesAction::List => block_on(async {
            let machines = client::machines().await.map_err(failure)?;
            output.show(&machines, || listed(&machines))
        })?,
        MachinesAction::Create {
            name,
            kind,
            image,
            disc,
            memory,
            reserve,
            processors,
            disk,
            accelerated,
            fresh,
            start,
            agent,
        } => {
            let new = NewMachine {
                name,
                kind: Some(match kind {
                    MachineKind::Luft => Kind::Luft,
                    MachineKind::Windows => Kind::Windows,
                    MachineKind::Disc => Kind::Disc,
                }),
                image,
                disc: disc.map(|disc| {
                    std::path::absolute(&disc)
                        .unwrap_or(disc)
                        .to_string_lossy()
                        .into_owned()
                }),
                limits: limits::from_options(memory, reserve, processors),
                disk_gb: disk,
                graphics: accelerated.then_some(luft_machines::types::Graphics::Accelerated),
                fresh,
                agent: agent.or_else(agent::name),
            };
            create(new, start, output)
        }
        MachinesAction::Start {
            machine,
            wait_ready,
        } => block_on(async {
            let id = resolve(&machine).await?;
            client::start(&id).await.map_err(failure)?;
            if wait_ready {
                client::wait_ready(&id).await.map_err(failure)?;
            }
            Ok(())
        })?,
        MachinesAction::Stop { machine, force } => {
            simple(&machine, Action::Stop, |id| async move {
                client::stop(&id, force).await
            })
        }
        MachinesAction::Restart { machine } => simple(&machine, Action::Stop, |id| async move {
            client::restart(&id).await
        }),
        MachinesAction::Pause { machine } => simple(&machine, Action::Stop, |id| async move {
            client::pause(&id).await
        }),
        MachinesAction::Resume { machine } => simple(&machine, Action::Stop, |id| async move {
            client::resume(&id).await
        }),
        MachinesAction::Sleep { machine } => simple(&machine, Action::Stop, |id| async move {
            client::sleep(&id).await
        }),
        MachinesAction::Delete { machine } => simple(&machine, Action::Delete, |id| async move {
            client::delete(&id).await
        }),
        MachinesAction::Snapshot { machine, name } => block_on(async {
            let id = resolve(&machine).await?;
            let snapshot = client::snapshot(&id, name.as_deref().unwrap_or_default())
                .await
                .map_err(failure)?;
            output.show(&serde_json::json!({ "snapshot": snapshot }), || {
                snapshot.clone()
            })
        })?,
        MachinesAction::Restore { machine, snapshot } => block_on(async {
            let id = resolve(&machine).await?;
            let found = client::machine(&id).await.map_err(failure)?;
            let snapshot = found
                .snapshots
                .iter()
                .find(|kept| kept.id == snapshot || kept.name == snapshot)
                .ok_or_else(|| {
                    Failure::invalid(format!("{} has no snapshot called {snapshot}.", found.name))
                })?
                .id
                .clone();
            reviewed(&id, Action::Restore, "", || client::restore(&id, &snapshot)).await
        })?,
        MachinesAction::Fork { machine, name } => block_on(async {
            let id = resolve(&machine).await?;
            let name = name.unwrap_or_default();
            let copy = reviewed(&id, Action::Run, "", || client::fork(&id, &name)).await?;
            let machine = client::machine(&copy).await.map_err(failure)?;
            output.show(&machine, || described(&machine))
        })?,
        MachinesAction::Exec {
            machine,
            user,
            cwd,
            env,
            command,
        } => {
            let env = env
                .iter()
                .map(|pair| {
                    pair.split_once('=')
                        .map(|(name, value)| (name.to_owned(), value.to_owned()))
                        .ok_or_else(|| Failure::invalid(format!("“{pair}” isn't NAME=VALUE.")))
                })
                .collect::<Outcome<Vec<_>>>()?;
            exec(
                &machine,
                Command {
                    argv: command,
                    user,
                    cwd,
                    env,
                },
            )
        }
        MachinesAction::Cp { from, to } => copy(&from, &to),
        MachinesAction::Screenshot {
            machine,
            output: file,
        } => block_on(async {
            let id = resolve(&machine).await?;
            let png = reviewed(&id, Action::Drive, "", || client::screenshot(&id)).await?;
            std::fs::write(Path::new(&file), png)?;
            Ok(())
        })?,
        MachinesAction::Type { machine, text } => simple(&machine, Action::Drive, |id| {
            let text = text.clone();
            async move { client::type_text(&id, &text).await }
        }),
        MachinesAction::Key { machine, keys } => simple(&machine, Action::Drive, |id| {
            let keys = keys.clone();
            async move { client::press(&id, &keys).await }
        }),
        MachinesAction::Click {
            machine,
            x,
            y,
            button,
        } => {
            let button = match button {
                MouseButton::Left => Button::Left,
                MouseButton::Middle => Button::Middle,
                MouseButton::Right => Button::Right,
            };
            simple(&machine, Action::Drive, |id| async move {
                client::click(&id, x, y, button).await
            })
        }
        MachinesAction::Move { machine, x, y } => {
            simple(&machine, Action::Drive, |id| async move {
                client::move_pointer(&id, x, y).await
            })
        }
        MachinesAction::WaitReady { machine } => block_on(async {
            let id = resolve(&machine).await?;
            client::wait_ready(&id).await.map_err(failure)
        })?,
        MachinesAction::Apps { machine } => block_on(async {
            let id = resolve(&machine).await?;
            let apps = reviewed(&id, Action::Drive, "", || client::apps(&id)).await?;
            output.show(&apps, || {
                apps.iter()
                    .map(|app| format!("{}\t{}", app.name, app.id))
                    .collect::<Vec<_>>()
                    .join("\n")
            })
        })?,
        MachinesAction::Launch { machine, app } => block_on(async {
            let id = resolve(&machine).await?;
            reviewed(&id, Action::Run, &app, || client::launch(&id, &app)).await
        })?,
        MachinesAction::Seamless { machine, switch } => {
            let change = Change {
                seamless: Some(matches!(switch, Switch::On)),
                ..Change::default()
            };
            simple(&machine, Action::Change, |id| {
                let change = change.clone();
                async move { client::change(&id, &change).await }
            })
        }
        MachinesAction::Limit {
            machine,
            memory,
            reserve,
            processors,
        } => {
            let change = Change {
                limits: Some(limits::from_options(memory, reserve, processors)),
                ..Change::default()
            };
            simple(&machine, Action::Change, |id| {
                let change = change.clone();
                async move { client::change(&id, &change).await }
            })
        }
        MachinesAction::Activity { machine, text } => simple(&machine, Action::Drive, |id| {
            let text = text.clone();
            async move { client::set_activity(&id, &text).await }
        }),
    }
}

fn simple<F, Fut>(machine: &str, action: luft_machines::types::Action, call: F) -> Outcome
where
    F: Fn(String) -> Fut,
    Fut: Future<Output = Result<(), client::Refused>>,
{
    block_on(async {
        let id = resolve(machine).await?;
        reviewed(&id, action, "", || call(id.clone())).await
    })?
}
