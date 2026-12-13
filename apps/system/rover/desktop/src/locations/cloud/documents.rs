use luft_accounts::client;
use luft_accounts::types::{Document, ExportFormat};
use luft_app::Commands;
use sabine::SabineWindow;
use serde::Deserialize;
use specta::Type;

#[derive(Deserialize, Type)]
struct Folder {
    path: String,
}

#[derive(Deserialize, Type)]
struct Export {
    path: String,
    format: ExportFormat,
    folder: String,
}

#[derive(Deserialize, Type)]
struct Rename {
    path: String,
    name: String,
}

async fn documents(Folder { path }: Folder) -> Result<Vec<Document>, String> {
    client::documents(&path).await
}

pub fn register(window: SabineWindow) -> SabineWindow {
    window
        .command_async("cloud_documents", documents)
        .command_async(
            "cloud_export_document",
            |Export {
                 path,
                 format,
                 folder,
             }| async move { client::export_document(&path, format, &folder).await },
        )
        .command_async(
            "cloud_rename_document",
            |Rename { path, name }| async move { client::rename_document(&path, &name).await },
        )
        .command_async("cloud_trash_document", |Folder { path }| async move {
            client::trash_document(&path).await
        })
}
