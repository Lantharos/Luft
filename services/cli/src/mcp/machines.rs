//! Virtual machines for agents, as `luft machines` offers them: machines an
//! agent makes are its own to drive, and touching the person's machines
//! waits for them to approve it on the screen.

use std::fs::File;
use std::io::{Read, Seek, SeekFrom, Write};
use std::os::fd::AsFd;

use base64::Engine;
use luft_machines::types::{Action, Button, Command, Graphics, Kind, Limits, Memory, NewMachine};
use luft_machines::{client, input};
use serde_json::{Map, Value as Json, json};

use super::tools::{Tool, text, to_json};
use crate::failure::{Failure, Outcome};
use crate::machines::{copy_out, failure, resolve, reviewed};

const OUTPUT_KEPT: u64 = 256 * 1024;

pub enum Reply {
    Json(Json),
    Png(String),
}

fn machine_only() -> Json {
    json!({ "type": "object", "required": ["machine"], "properties": {
        "machine": { "type": "string", "description": "The machine's id or name." }
    } })
}

fn with(properties: Json, required: &[&str]) -> Json {
    let mut schema = machine_only();
    schema["properties"]
        .as_object_mut()
        .expect("properties are an object")
        .extend(
            properties
                .as_object()
                .expect("properties are an object")
                .clone(),
        );
    for name in required {
        schema["required"]
            .as_array_mut()
            .expect("required is a list")
            .push(json!(name));
    }
    schema
}

fn nothing() -> Json {
    json!({ "type": "object", "properties": {} })
}

fn create_schema() -> Json {
    json!({ "type": "object", "properties": {
        "name": { "type": "string" },
        "kind": { "type": "string", "enum": ["luft", "windows", "disc"], "default": "luft" },
        "image": { "type": "string", "description": "For Luft: nightly, stable or a local image such as localhost/luft:45, which is what os/image/build.sh makes. Machines of an image used before start in seconds." },
        "disc": { "type": "string", "description": "For Windows and disc machines: the path of the .iso to start from." },
        "memoryLimitMb": { "type": "integer", "minimum": 1024, "description": "The most memory the machine takes. Left out, it shares the computer's memory like an app, taking only what it uses." },
        "reserveMemory": { "type": "boolean", "description": "Set memoryLimitMb aside for the machine alone before it starts, never swapped out." },
        "processorLimit": { "type": "integer", "minimum": 1, "description": "The most processor time the machine gets, in processors. It sees all of the computer's either way." },
        "diskGb": { "type": "integer", "minimum": 8 },
        "accelerated": { "type": "boolean", "description": "Use the computer's graphics card. Such machines can't sleep, keep what's running in snapshots or start from a template." },
        "fresh": { "type": "boolean", "description": "Throw away what changed each time the machine stops." },
        "start": { "type": "boolean", "description": "Start the machine and wait until it's up and its guest agent answers.", "default": true }
    } })
}

fn run_schema() -> Json {
    with(
        json!({
            "command": { "type": "array", "items": { "type": "string" }, "description": "The program and its arguments, such as [\"sh\", \"-c\", \"systemctl --failed\"]." },
            "user": { "type": "string", "description": "The account to run as; the system administrator when left out. Luft machines made from an image have the account create_machine reported." },
            "cwd": { "type": "string" },
            "stdin": { "type": "string" }
        }),
        &["command"],
    )
}

pub const TOOLS: [Tool; 17] = [
    Tool {
        name: "list_machines",
        description: "The virtual machines: the person's and those agents made, with their state, owner and what they're running.",
        schema: nothing,
        writes: false,
    },
    Tool {
        name: "create_machine",
        description: "Makes a virtual machine, which is yours to drive and delete. A Luft machine from an image installs it the first time, which takes minutes; later machines of that image are up in seconds. The result has the account to sign in with.",
        schema: create_schema,
        writes: true,
    },
    Tool {
        name: "start_machine",
        description: "Starts a machine, waking it where it was when it sleeps, and waits until its guest agent answers when it has one.",
        schema: machine_only,
        writes: true,
    },
    Tool {
        name: "stop_machine",
        description: "Shuts a machine down, or switches it off at once with force, which also drops what a sleeping machine had running.",
        schema: || with(json!({ "force": { "type": "boolean" } }), &[]),
        writes: true,
    },
    Tool {
        name: "sleep_machine",
        description: "Keeps what's running on the disk and stops the machine; starting it wakes it in about a second.",
        schema: machine_only,
        writes: true,
    },
    Tool {
        name: "snapshot_machine",
        description: "Keeps the machine as it is now, with what's running when it runs.",
        schema: || with(json!({ "name": { "type": "string" } }), &[]),
        writes: true,
    },
    Tool {
        name: "restore_machine",
        description: "Puts a machine back to one of its snapshots, by id or name.",
        schema: || with(json!({ "snapshot": { "type": "string" } }), &["snapshot"]),
        writes: true,
    },
    Tool {
        name: "fork_machine",
        description: "Copies a machine into a new one of yours, in a second or two, even while it runs.",
        schema: || with(json!({ "name": { "type": "string" } }), &[]),
        writes: true,
    },
    Tool {
        name: "delete_machine",
        description: "Deletes a machine with its snapshots.",
        schema: machine_only,
        writes: true,
    },
    Tool {
        name: "run_in_machine",
        description: "Runs a command in a running Luft machine through its guest agent and returns its exit code, output and errors.",
        schema: run_schema,
        writes: true,
    },
    Tool {
        name: "copy_to_machine",
        description: "Copies a file from this computer into a running Luft machine.",
        schema: || {
            with(
                json!({ "from": { "type": "string" }, "to": { "type": "string", "description": "The full path inside the machine." } }),
                &["from", "to"],
            )
        },
        writes: true,
    },
    Tool {
        name: "copy_from_machine",
        description: "Copies a file out of a running Luft machine onto this computer.",
        schema: || {
            with(
                json!({ "from": { "type": "string", "description": "The full path inside the machine." }, "to": { "type": "string" } }),
                &["from", "to"],
            )
        },
        writes: true,
    },
    Tool {
        name: "machine_screenshot",
        description: "A picture of a running machine's screen.",
        schema: machine_only,
        writes: false,
    },
    Tool {
        name: "type_in_machine",
        description: "Types text on a running machine's keyboard.",
        schema: || with(json!({ "text": { "type": "string" } }), &["text"]),
        writes: true,
    },
    Tool {
        name: "press_keys_in_machine",
        description: "Presses keys together on a running machine, such as [\"ctrl\", \"alt\", \"t\"] or [\"enter\"].",
        schema: || {
            with(
                json!({ "keys": { "type": "array", "items": { "type": "string" } } }),
                &["keys"],
            )
        },
        writes: true,
    },
    Tool {
        name: "click_in_machine",
        description: "Clicks at a point of a running machine's screen, in pixels from its top left as machine_screenshot shows it.",
        schema: || {
            with(
                json!({ "x": { "type": "integer" }, "y": { "type": "integer" }, "button": { "type": "string", "enum": ["left", "middle", "right"], "default": "left" } }),
                &["x", "y"],
            )
        },
        writes: true,
    },
    Tool {
        name: "set_machine_activity",
        description: "Says what you're doing in a machine, as the person sees it beside the machine while it runs. Commands run_in_machine runs show by themselves.",
        schema: || with(json!({ "text": { "type": "string" } }), &["text"]),
        writes: true,
    },
];

fn flag(arguments: &Map<String, Json>, key: &str) -> Option<bool> {
    arguments.get(key).and_then(Json::as_bool)
}

fn number(arguments: &Map<String, Json>, key: &str) -> Option<u32> {
    arguments
        .get(key)
        .and_then(Json::as_u64)
        .map(|value| value as u32)
}

fn strings(arguments: &Map<String, Json>, key: &str) -> Outcome<Vec<String>> {
    arguments
        .get(key)
        .and_then(Json::as_array)
        .map(|items| {
            items
                .iter()
                .filter_map(|item| item.as_str().map(str::to_owned))
                .collect()
        })
        .filter(|items: &Vec<String>| !items.is_empty())
        .ok_or_else(|| Failure::invalid(format!("{key} is missing.")))
}

fn optional(arguments: &Map<String, Json>, key: &str) -> Option<String> {
    arguments.get(key).and_then(Json::as_str).map(str::to_owned)
}

fn limits(arguments: &Map<String, Json>) -> Outcome<Limits> {
    let memory = match (
        number(arguments, "memoryLimitMb"),
        flag(arguments, "reserveMemory").unwrap_or(false),
    ) {
        (None, true) => return Err(Failure::invalid("reserveMemory needs memoryLimitMb.")),
        (None, false) => Memory::Shared,
        (Some(mb), false) => Memory::Capped { mb },
        (Some(mb), true) => Memory::Reserved { mb },
    };
    Ok(Limits {
        memory,
        processors: number(arguments, "processorLimit"),
    })
}

async fn create(arguments: &Map<String, Json>, agent: Option<String>) -> Outcome<Json> {
    let kind = match arguments
        .get("kind")
        .and_then(Json::as_str)
        .unwrap_or("luft")
    {
        "luft" => Kind::Luft,
        "windows" => Kind::Windows,
        "disc" => Kind::Disc,
        other => {
            return Err(Failure::invalid(format!(
                "There's no kind of machine called {other}."
            )));
        }
    };
    let new = NewMachine {
        name: optional(arguments, "name"),
        kind: Some(kind),
        image: optional(arguments, "image"),
        disc: optional(arguments, "disc"),
        limits: limits(arguments)?,
        disk_gb: number(arguments, "diskGb"),
        graphics: flag(arguments, "accelerated")
            .filter(|on| *on)
            .map(|_| Graphics::Accelerated),
        fresh: flag(arguments, "fresh").unwrap_or(false),
        agent,
    };
    let id = client::create(&new).await.map_err(failure)?;
    if flag(arguments, "start").unwrap_or(true) {
        client::start(&id).await.map_err(failure)?;
        if kind != Kind::Disc {
            client::wait_ready(&id).await.map_err(failure)?;
        }
    }
    to_json(&client::machine(&id).await.map_err(failure)?)
}

/// The end of what a command wrote, saying how much before it was left out.
fn read_back(mut file: File) -> Outcome<String> {
    let left_out = file.metadata()?.len().saturating_sub(OUTPUT_KEPT);
    file.seek(SeekFrom::Start(left_out))?;
    let mut kept = Vec::new();
    file.read_to_end(&mut kept)?;
    let text = String::from_utf8_lossy(&kept);
    Ok(if left_out == 0 {
        text.into_owned()
    } else {
        format!("[{left_out} bytes left out]\n{text}")
    })
}

async fn run(id: &str, arguments: &Map<String, Json>) -> Outcome<Json> {
    let command = Command {
        argv: strings(arguments, "command")?,
        user: optional(arguments, "user"),
        cwd: optional(arguments, "cwd"),
        env: Vec::new(),
    };
    let stdin = match optional(arguments, "stdin").filter(|input| !input.is_empty()) {
        Some(input) => {
            let mut file = tempfile::tempfile()?;
            file.write_all(input.as_bytes())?;
            file.rewind()?;
            file
        }
        None => File::open("/dev/null")?,
    };
    let (stdout, stderr) = (tempfile::tempfile()?, tempfile::tempfile()?);
    let code = reviewed(
        id,
        Action::Run,
        &command.detail(input::gives(&stdin)?),
        || client::run(id, &command, stdin.as_fd(), stdout.as_fd(), stderr.as_fd()),
    )
    .await?;
    Ok(json!({ "exitCode": code, "stdout": read_back(stdout)?, "stderr": read_back(stderr)? }))
}

fn done(what: &str, id: &str) -> Json {
    json!({ what: id })
}

pub async fn call(
    name: &str,
    arguments: Map<String, Json>,
    agent: Option<String>,
) -> Option<Outcome<Reply>> {
    if name == "list_machines" {
        return Some(
            client::machines()
                .await
                .map_err(failure)
                .and_then(|machines| to_json(&machines))
                .map(Reply::Json),
        );
    }
    if name == "create_machine" {
        return Some(create(&arguments, agent).await.map(Reply::Json));
    }
    if !TOOLS.iter().any(|tool| tool.name == name) {
        return None;
    }
    Some(on_machine(name, &arguments).await)
}

async fn on_machine(name: &str, arguments: &Map<String, Json>) -> Outcome<Reply> {
    let id = resolve(text(arguments, "machine")?).await?;
    let id = id.as_str();
    let answer = match name {
        "start_machine" => {
            client::start(id).await.map_err(failure)?;
            if client::machine(id).await.map_err(failure)?.kind == Kind::Luft {
                client::wait_ready(id).await.map_err(failure)?;
            }
            done("started", id)
        }
        "stop_machine" => {
            let force = flag(arguments, "force").unwrap_or(false);
            reviewed(id, Action::Stop, "", || client::stop(id, force)).await?;
            done("stopped", id)
        }
        "sleep_machine" => {
            reviewed(id, Action::Stop, "", || client::sleep(id)).await?;
            done("asleep", id)
        }
        "snapshot_machine" => {
            let name = optional(arguments, "name").unwrap_or_default();
            json!({ "snapshot": reviewed(id, Action::Change, "", || client::snapshot(id, &name)).await? })
        }
        "restore_machine" => {
            let wanted = text(arguments, "snapshot")?;
            let machine = client::machine(id).await.map_err(failure)?;
            let snapshot = machine
                .snapshots
                .iter()
                .find(|kept| kept.id == wanted || kept.name == wanted)
                .ok_or_else(|| {
                    Failure::invalid(format!("{} has no snapshot called {wanted}.", machine.name))
                })?
                .id
                .clone();
            reviewed(id, Action::Restore, "", || client::restore(id, &snapshot)).await?;
            done("restored", id)
        }
        "fork_machine" => {
            let name = optional(arguments, "name").unwrap_or_default();
            let copy = reviewed(id, Action::Copy, "", || client::fork(id, &name)).await?;
            to_json(&client::machine(&copy).await.map_err(failure)?)?
        }
        "delete_machine" => {
            reviewed(id, Action::Delete, "", || client::delete(id)).await?;
            done("deleted", id)
        }
        "run_in_machine" => run(id, arguments).await?,
        "copy_to_machine" => {
            let (from, to) = (text(arguments, "from")?, text(arguments, "to")?);
            let source = std::fs::File::open(from)?;
            let mode =
                std::os::unix::fs::PermissionsExt::mode(&source.metadata()?.permissions()) & 0o7777;
            reviewed(id, Action::Write, to, || {
                client::copy_in(id, source.as_fd(), to, mode)
            })
            .await?;
            json!({ "copied": to })
        }
        "copy_from_machine" => {
            let (from, to) = (text(arguments, "from")?, text(arguments, "to")?);
            copy_out(id, from, to).await?;
            json!({ "copied": to })
        }
        "machine_screenshot" => {
            let png = reviewed(id, Action::Drive, "", || client::screenshot(id)).await?;
            return Ok(Reply::Png(
                base64::engine::general_purpose::STANDARD.encode(png),
            ));
        }
        "type_in_machine" => {
            let typed = text(arguments, "text")?;
            reviewed(id, Action::Drive, "", || client::type_text(id, typed)).await?;
            json!({ "typed": typed })
        }
        "press_keys_in_machine" => {
            let keys = strings(arguments, "keys")?;
            reviewed(id, Action::Drive, "", || client::press(id, &keys)).await?;
            json!({ "pressed": keys })
        }
        "click_in_machine" => {
            let (x, y) = (
                number(arguments, "x").unwrap_or(0),
                number(arguments, "y").unwrap_or(0),
            );
            let button = match arguments
                .get("button")
                .and_then(Json::as_str)
                .unwrap_or("left")
            {
                "middle" => Button::Middle,
                "right" => Button::Right,
                _ => Button::Left,
            };
            reviewed(id, Action::Drive, "", || client::click(id, x, y, button)).await?;
            json!({ "clicked": [x, y] })
        }
        "set_machine_activity" => {
            let activity = text(arguments, "text")?;
            reviewed(id, Action::Drive, "", || client::set_activity(id, activity)).await?;
            done("activity", activity)
        }
        _ => unreachable!("every machine tool is answered above"),
    };
    Ok(Reply::Json(answer))
}
