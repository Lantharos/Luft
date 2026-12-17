use super::state;
use serde::Deserialize;
use specta::Type;

type Group = (i32, i32, f64, u32, Vec<(String, String)>);

#[derive(Deserialize, Type)]
pub struct Apply {
    serial: u32,
    logical: Vec<Logical>,
}

#[derive(Deserialize, Type)]
struct Logical {
    x: i32,
    y: i32,
    scale: f64,
    transform: u32,
    primary: bool,
    monitors: Vec<Output>,
}

#[derive(Deserialize, Type)]
struct Output {
    connector: String,
    mode: String,
}

pub async fn apply(
    Apply {
        serial,
        mut logical,
    }: Apply,
) -> Result<(), String> {
    logical.sort_by_key(|g| !g.primary);
    let groups: Vec<Group> = logical
        .into_iter()
        .map(|g| {
            let monitors = g
                .monitors
                .into_iter()
                .map(|m| (m.connector, m.mode))
                .collect();
            (g.x, g.y, g.scale, g.transform, monitors)
        })
        .collect();
    state::proxy()
        .await?
        .call("Apply", &(serial, groups))
        .await
        .map_err(|error| error.to_string())
}
