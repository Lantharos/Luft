mod access;
mod error;
mod files;
mod idle;
mod options;
mod password;
mod service;
mod store;
mod system;
mod wallpaper;

use std::path::Path;
use std::process::ExitCode;
use std::sync::Arc;
use std::time::Duration;

use idle::Idle;
use options::Options;
use service::Greeter;
use store::Store;
use system::greetd::Greetd;

const NAME: &str = "com.lantharos.Greeter1";
const PATH: &str = "/com/lantharos/Greeter1";
const IDLE_TIMEOUT: Duration = Duration::from_secs(60);

#[tokio::main(flavor = "current_thread")]
async fn main() -> ExitCode {
    luft_dbus::panics::report();
    if std::env::args().nth(1).as_deref() == Some(wallpaper::ENCODE_FLAG) {
        return wallpaper::encode_standard_input();
    }
    if std::env::args().nth(1).as_deref() == Some(password::FLAG) {
        return password::serve().await;
    }
    let options = match Options::parse(std::env::args().skip(1)) {
        Ok(options) => options,
        Err(message) => {
            eprintln!("{message}");
            return ExitCode::from(2);
        }
    };
    if options.developer_tools_on {
        return developer_tools_on(&options);
    }
    if let Some(path) = &options.write_greetd_config {
        return write_greetd_config(&options, path);
    }
    match serve(options).await {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("Couldn't serve {NAME}: {error}");
            ExitCode::FAILURE
        }
    }
}

fn write_greetd_config(options: &Options, path: &Path) -> ExitCode {
    match Greetd::new(&options.state_dir).write_config(path) {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("Couldn't write {}: {error}", path.display());
            ExitCode::FAILURE
        }
    }
}

fn developer_tools_on(options: &Options) -> ExitCode {
    if Store::new(options.state_dir.clone()).developer_tools() {
        ExitCode::SUCCESS
    } else {
        ExitCode::FAILURE
    }
}

async fn serve(options: Options) -> zbus::Result<()> {
    let idle = Arc::new(Idle::default());
    let connection = zbus::connection::Builder::system()
        .serve_at(PATH, Greeter::new(options, idle.clone()))
        .name(NAME)
        .build()
        .await?;
    tokio::select! {
        () = idle.wait(IDLE_TIMEOUT) => {}
        followed = follow_policy(&connection) => followed?,
    }
    connection.release_name(NAME).await?;
    Ok(())
}

async fn follow_policy(connection: &zbus::Connection) -> zbus::Result<()> {
    let mut policy = luft_policy::Follow::start()?;
    let greeter = connection
        .object_server()
        .interface::<_, Greeter>(PATH)
        .await?;
    loop {
        policy.changed().await?;
        let emitter = greeter.signal_emitter();
        greeter.get().await.developer_tools_changed(emitter).await?;
        greeter.get().await.automatic_login_changed(emitter).await?;
    }
}
