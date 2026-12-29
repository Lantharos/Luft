use std::fs::File;
use std::io::{Read, Seek};
use std::sync::{Arc, Mutex, PoisonError};

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use clap::Parser;
use rmcp::model::{
    CallToolRequestParams, CallToolResponse, CallToolResult, ContentBlock, Implementation,
    ListToolsResult, PaginatedRequestParams, ServerCapabilities, ServerConfig, Tool,
};
use rmcp::service::RequestContext;
use rmcp::{ErrorData, RoleServer, ServerHandler, ServiceExt};
use rustix::fs::{MemfdFlags, memfd_create};
use serde_json::{Value, json};

use crate::{
    Cli, Failure, connect_session, connection, describe, interact, observe, run, target::Target,
    windows,
};

/// Serves one agent, and remembers the programs it started so they close
/// when it finishes or goes away.
#[derive(Clone, Default)]
struct Tandem {
    started: Arc<Mutex<Vec<String>>>,
}

impl Tandem {
    fn remember(&self, handle: &str) {
        self.started
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .push(handle.to_owned());
    }

    async fn finish(&self) -> Result<(), Failure> {
        let started =
            std::mem::take(&mut *self.started.lock().unwrap_or_else(PoisonError::into_inner));
        for handle in &started {
            if let Ok(service) = connection(Some(handle)).await {
                let _ = service.stop(handle).await;
            }
        }
        Ok(connect_session().await?.finish().await?)
    }
}

fn tool(
    name: &'static str,
    description: &'static str,
    properties: Value,
    required: &[&str],
) -> Tool {
    let schema = json!({"type":"object","properties":properties,"required":required,"additionalProperties":false});
    Tool::new(
        name,
        description,
        Arc::new(schema.as_object().unwrap().clone()),
    )
}

fn tools() -> Vec<Tool> {
    let window = json!({"window":{"type":"string","description":"Launch handle, target from windows, or focused"}});
    let args = json!({"type":"array","items":{"type":"string"},"minItems":1});
    vec![
        tool(
            "run",
            "Launch on the agent workspace with shared app data. Set nested to true for a separate display and runtime. Returns a handle. This runs a local command with your account's privileges.",
            json!({"command":args,"nested":{"type":"boolean"},"size":{"type":"string","description":"Display size, e.g. 1280x800"}}),
            &["command"],
        ),
        tool(
            "windows",
            "List windows and dimensions. Use the returned target for observe and interact.",
            json!({"handle":{"type":"string"},"desktop":{"type":"boolean","description":"Ask to include personal windows"}}),
            &[],
        ),
        tool(
            "inspect",
            "Read accessible controls and labels, or return an image when the tree is unavailable.",
            window.clone(),
            &["window"],
        ),
        tool(
            "observe",
            "Return a PNG, controls, and the last user selection in pointed [x,y,width,height] and sketch [x,y,...]. Inspect the pixels before and after changes.",
            window,
            &["window"],
        ),
        tool(
            "interact",
            "Pass separate arguments for focus WINDOW, handoff WINDOW, return WINDOW, mark WINDOW X Y WIDTH HEIGHT, circle or arrow WINDOW X Y TO_X TO_Y, stroke WINDOW X Y ..., label WINDOW X Y TEXT, say WINDOW TEXT, color RRGGBB (choose your session color for cursor, glow and annotations, or use default), caption TEXT [--window WINDOW] [--above | --at X Y] (desktop logical coordinates or window pixels), clear WINDOW, activate WINDOW ID, click WINDOW X Y [--double], move WINDOW X Y, drag WINDOW X Y TO_X TO_Y, scroll WINDOW X Y [--dy N], type WINDOW TEXT or key WINDOW COMBO. Coordinates use screenshot pixels.",
            json!({"args":args}),
            &["args"],
        ),
        tool(
            "stop",
            "Close a launched program and its private display.",
            json!({"handle":{"type":"string"}}),
            &["handle"],
        ),
        tool(
            "finish",
            "Call this when your work with the desktop is done. Closes every program you launched, returns windows you were handed and ends your pointer, the glow and the privacy indicator. You keep your permission.",
            json!({}),
            &[],
        ),
    ]
}

fn required<'a>(args: &'a Value, key: &str) -> Result<&'a str, Failure> {
    args[key]
        .as_str()
        .ok_or_else(|| Failure(format!("Expected {key}")))
}

async fn call(tandem: &Tandem, name: &str, args: Value) -> Result<Vec<ContentBlock>, Failure> {
    match name {
        "inspect" | "observe" => {
            let target = required(&args, "window")?
                .parse::<Target>()
                .map_err(Failure)?;
            let service = connection(target.handle()).await?;
            let window = target.resolve(&service).await?;
            if name == "inspect"
                && let Some(tree) = crate::inspect(&service, window.id).await?
            {
                return Ok(vec![ContentBlock::text(tree.to_string())]);
            }
            let fd = memfd_create("tandem", MemfdFlags::CLOEXEC).map_err(std::io::Error::from)?;
            let mut file = File::from(fd);
            let info = observe(&service, &window, &file, name == "observe").await?;
            file.rewind()?;
            let mut image = Vec::new();
            file.read_to_end(&mut image)?;
            Ok(vec![
                ContentBlock::text(info.to_string()),
                ContentBlock::image(STANDARD.encode(image), "image/png"),
            ])
        }
        "windows" => {
            let handle = args
                .get("handle")
                .map(|_| required(&args, "handle"))
                .transpose()?;

            let service = connection(handle).await?;
            if args["desktop"] == true {
                if handle.is_some() {
                    return Err(Failure("Choose either desktop or a handle".into()));
                }
                service.request_desktop().await?;
            }
            let items = windows(&service, handle.unwrap_or_default()).await?;
            Ok(vec![ContentBlock::text(
                Value::Array(items.iter().map(describe).collect()).to_string(),
            )])
        }
        "run" => {
            let command: Vec<String> = serde_json::from_value(args["command"].clone())
                .map_err(|e| Failure(e.to_string()))?;
            if command.is_empty() {
                return Err(Failure("Expected a command".into()));
            }
            let size = crate::cli::parse_size(args["size"].as_str().unwrap_or("1280x800"))
                .map_err(Failure)?;
            let command: Vec<_> = command.into_iter().map(Into::into).collect();
            let workspace = !args["nested"].as_bool().unwrap_or(false);
            if workspace && args.get("size").is_some() {
                return Err(Failure("Size applies to private displays only".into()));
            }
            let handle = run(false, workspace, false, &size, Some(30000), None, &command).await?;
            tandem.remember(&handle);
            Ok(vec![ContentBlock::text(handle)])
        }
        "interact" => {
            let input: Vec<String> =
                serde_json::from_value(args["args"].clone()).map_err(|e| Failure(e.to_string()))?;
            if !matches!(
                input.first().map(String::as_str),
                Some(
                    "focus"
                        | "handoff"
                        | "return"
                        | "circle"
                        | "arrow"
                        | "stroke"
                        | "label"
                        | "say"
                        | "color"
                        | "caption"
                        | "mark"
                        | "clear"
                        | "activate"
                        | "click"
                        | "move"
                        | "drag"
                        | "scroll"
                        | "type"
                        | "key"
                )
            ) {
                return Err(Failure("Expected an input command".into()));
            }
            let cli = Cli::try_parse_from(std::iter::once("tandem".to_owned()).chain(input))
                .map_err(|e| Failure(e.to_string()))?;
            interact(cli.command).await?;
            Ok(vec![ContentBlock::text("Done")])
        }
        "stop" => {
            let handle = required(&args, "handle")?;

            connection(Some(handle)).await?.stop(handle).await?;
            Ok(vec![ContentBlock::text("Stopped")])
        }
        "finish" => {
            tandem.finish().await?;
            Ok(vec![ContentBlock::text("Finished")])
        }
        _ => Err(Failure("Unknown tool".into())),
    }
}

impl ServerHandler for Tandem {
    fn get_info(&self) -> ServerConfig {
        ServerConfig::new(ServerCapabilities::builder().enable_tools().build())
        .with_server_info(Implementation::new("tandem",env!("CARGO_PKG_VERSION")))
        .with_instructions("Launch apps privately with run. Observe the actual rendered window before and after changes. Inspect spacing, clipping, hover and focus visually. Call finish when you are done.")
    }
    async fn list_tools(
        &self,
        _request: Option<PaginatedRequestParams>,
        _context: RequestContext<RoleServer>,
    ) -> Result<ListToolsResult, ErrorData> {
        Ok(ListToolsResult::with_all_items(tools()))
    }
    async fn call_tool(
        &self,
        request: CallToolRequestParams,
        _context: RequestContext<RoleServer>,
    ) -> Result<CallToolResponse, ErrorData> {
        Ok(match call(
            self,
            &request.name,
            Value::Object(request.arguments.unwrap_or_default()),
        )
        .await
        {
            Ok(content) => CallToolResult::success(content),
            Err(Failure(message)) => CallToolResult::error(vec![ContentBlock::text(message)]),
        }
        .into())
    }
}

pub async fn serve() -> Result<(), Failure> {
    let tandem = Tandem::default();
    let running = tandem
        .clone()
        .serve(rmcp::transport::stdio())
        .await
        .map_err(|e| Failure(e.to_string()))?;
    running
        .waiting()
        .await
        .map_err(|e| Failure(e.to_string()))?;
    tandem.finish().await
}
