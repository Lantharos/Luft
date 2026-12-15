use std::sync::Mutex;

use luft_app::camera::{Camera, Request};
use luft_app::{Commands, Empty};
use sabine::{CommandRequest, CommandResponse, CommandResult, SabineWindow};

static CAMERA: Mutex<Option<Camera>> = Mutex::new(None);

const REQUEST: Request = Request {
    app_name: "Heft",
    app_id: crate::APP_ID,
    size: (1280, 720),
    largest: (1920, 1080),
};

async fn open(Empty {}: Empty) -> Result<bool, String> {
    let Some(camera) = Camera::open(REQUEST).await? else {
        return Ok(false);
    };
    *CAMERA.lock().expect("camera lock") = Some(camera);
    Ok(true)
}

fn close(Empty {}: Empty) -> Result<(), String> {
    CAMERA.lock().expect("camera lock").take();
    Ok(())
}

fn frame(_: CommandRequest) -> CommandResult {
    let frame = CAMERA
        .lock()
        .expect("camera lock")
        .as_ref()
        .and_then(Camera::take_frame);
    Ok(CommandResponse::bytes(
        frame.map(|frame| frame.into_bytes()).unwrap_or_default(),
    ))
}

pub fn register(window: SabineWindow) -> SabineWindow {
    window
        .command_async("camera_open", open)
        .command("camera_close", close)
        .bridge_handler("camera_frame", frame)
}
