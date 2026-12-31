use luft_app::Empty;
use serde::Deserialize;
use serde_json::{Value, json};
use settings_lib::{
    app_sounds,
    effects::{self, custom},
};

#[derive(Deserialize)]
#[serde(tag = "op", content = "data", rename_all = "camelCase")]
enum Action {
    Play(effects::Sample),
    VolumeChanged,
    Choose(custom::Sound),
    ChooseSet { title: String, names: Vec<String> },
    Reset(custom::Sound),
    ResetAll,
    List,
    Set(app_sounds::SoundChoice),
}

pub(super) async fn run(command: Value) -> Result<Value, String> {
    let action = serde_json::from_value(command).map_err(|error| error.to_string())?;
    match action {
        Action::Play(sound) => effects::preview(sound).await?,
        Action::VolumeChanged => effects::play("audio-volume-change".into()).await?,
        Action::Choose(sound) => custom::choose(sound).await?,
        Action::ChooseSet { title, names } => {
            return Ok(json!(custom::choose_set(title, names).await?));
        }
        Action::Reset(sound) => custom::reset(sound)?,
        Action::ResetAll => custom::reset_all(Empty {})?,
        Action::List => return Ok(json!(app_sounds::list())),
        Action::Set(choice) => app_sounds::set(choice)?,
    };
    Ok(Value::Null)
}
