//! luft for AI agents, over the Model Context Protocol on standard input and
//! output: `luft mcp` is what an agent is pointed at.

mod machines;
mod tools;

use std::sync::Arc;

use rmcp::model::{
    CallToolRequestParams, CallToolResponse, CallToolResult, ContentBlock, Implementation,
    ListToolsResult, PaginatedRequestParams, ServerCapabilities, ServerConfig, Tool,
    ToolAnnotations,
};
use rmcp::service::RequestContext;
use rmcp::{ErrorData, RoleServer, ServerHandler, ServiceExt};
use serde_json::Value as Json;

use crate::failure::{Failure, Outcome};
use crate::machines::agent;

const INSTRUCTIONS: &str = "luft changes Luft's settings for the person you work for and reads how the system is. \
Read describe_settings first, then make every change they asked for in one propose_changes call. \
System settings wait for the person to approve the whole set on their screen: nothing you send can skip that, \
so describe in your reply what you proposed, and respect a declined review. \
It also runs virtual machines: the ones you make with create_machine are yours to drive, \
and anything you do to the person's own machines waits for them to approve it.";

struct Luft;

fn listed(tool: &tools::Tool) -> Tool {
    let schema = match (tool.schema)() {
        Json::Object(schema) => schema,
        _ => serde_json::Map::new(),
    };
    let mut listed = Tool::new(tool.name, tool.description, Arc::new(schema));
    listed.annotations = Some(
        ToolAnnotations::new()
            .read_only(!tool.writes)
            .destructive(false),
    );
    listed
}

fn answer(result: Outcome<machines::Reply>) -> CallToolResult {
    match result {
        Ok(machines::Reply::Png(png)) => {
            CallToolResult::success(vec![ContentBlock::image(png, "image/png")])
        }
        Ok(machines::Reply::Json(value)) => {
            let mut done = CallToolResult::success(vec![ContentBlock::text(
                serde_json::to_string_pretty(&value).unwrap_or_default(),
            )]);
            done.structured_content = Some(value);
            done
        }
        Err(Failure { exit, message }) => CallToolResult::error(vec![ContentBlock::text(format!(
            "{message} (exit {})",
            exit as u8
        ))]),
    }
}

impl ServerHandler for Luft {
    fn get_info(&self) -> ServerConfig {
        ServerConfig::new(ServerCapabilities::builder().enable_tools().build())
            .with_server_info(Implementation::new("luft", env!("CARGO_PKG_VERSION")))
            .with_instructions(INSTRUCTIONS)
    }

    async fn list_tools(
        &self,
        _request: Option<PaginatedRequestParams>,
        _context: RequestContext<RoleServer>,
    ) -> Result<ListToolsResult, ErrorData> {
        Ok(ListToolsResult::with_all_items(
            tools::TOOLS
                .iter()
                .chain(&machines::TOOLS)
                .map(listed)
                .collect(),
        ))
    }

    async fn call_tool(
        &self,
        request: CallToolRequestParams,
        context: RequestContext<RoleServer>,
    ) -> Result<CallToolResponse, ErrorData> {
        let arguments = request.arguments.unwrap_or_default();
        let agent = context
            .peer
            .peer_info()
            .map(|info| agent::known(&info.client_info.name))
            .or_else(agent::name);
        let result = match machines::call(&request.name, arguments.clone(), agent).await {
            Some(result) => result,
            None => tools::call(&request.name, arguments)
                .await
                .map(machines::Reply::Json),
        };
        Ok(answer(result).into())
    }
}

pub fn serve() -> Outcome {
    let runtime = tokio::runtime::Builder::new_multi_thread()
        .worker_threads(2)
        .enable_all()
        .build()?;
    runtime.block_on(async {
        let running = Luft
            .serve(rmcp::transport::stdio())
            .await
            .map_err(|error| Failure::failed(error.to_string()))?;
        running
            .waiting()
            .await
            .map_err(|error| Failure::failed(error.to_string()))?;
        Ok(())
    })
}
