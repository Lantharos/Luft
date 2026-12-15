use luft_app::thumbnails::ThumbnailBatch;
use sabine::{AppEvent, SabineWindow};

use crate::details::properties::Measurement;
use crate::details::vcs::VcsStatusEvent;
use crate::files::counts::CountBatch;
use crate::files::operations::Operation;
use crate::files::watch::DirectoryChanged;
use crate::history::HistoryState;
use crate::integration::file_actions::FileAction;
use crate::locations::cloud::SignInStep;
use crate::locations::network::NetworkAsk;
use crate::search::SearchUpdate;

pub const OPERATIONS_CHANGED: AppEvent<Vec<Operation>> = AppEvent::new("rover.operations");
pub const DRIVES_CHANGED: AppEvent<()> = AppEvent::new("rover.drives");
pub const DIRECTORY_CHANGED: AppEvent<DirectoryChanged> = AppEvent::new("rover.directory");
pub const VCS_STATUS: AppEvent<VcsStatusEvent> = AppEvent::new("rover.vcs");
pub const HISTORY_CHANGED: AppEvent<HistoryState> = AppEvent::new("rover.history");
pub const THUMBNAILS_READY: AppEvent<ThumbnailBatch> = AppEvent::new("rover.thumbnails");
pub const SEARCH_RESULTS: AppEvent<SearchUpdate> = AppEvent::new("rover.search");
pub const MEASURE_PROGRESS: AppEvent<Measurement> = AppEvent::new("rover.measure");
pub const FOLDER_COUNTS: AppEvent<CountBatch> = AppEvent::new("rover.counts");
pub const NETWORK_CHANGED: AppEvent<()> = AppEvent::new("rover.network");
pub const NETWORK_ASK: AppEvent<NetworkAsk> = AppEvent::new("rover.network.ask");
pub const CLOUD_CHANGED: AppEvent<()> = AppEvent::new("rover.cloud");
pub const CLOUD_SIGN_IN: AppEvent<SignInStep> = AppEvent::new("rover.cloud.signIn");
pub const CLOSE_ASKED: AppEvent<()> = AppEvent::new("rover.closeAsked");
pub const ENCRYPTION_TOUCH: AppEvent<u8> = AppEvent::new("rover.encryption.touch");
pub const FILE_ACTIONS_CHANGED: AppEvent<Vec<FileAction>> = AppEvent::new("rover.fileActions");

pub fn declare(window: SabineWindow) -> SabineWindow {
    window
        .bridge_event(&OPERATIONS_CHANGED)
        .bridge_event(&DRIVES_CHANGED)
        .bridge_event(&DIRECTORY_CHANGED)
        .bridge_event(&VCS_STATUS)
        .bridge_event(&HISTORY_CHANGED)
        .bridge_event(&THUMBNAILS_READY)
        .bridge_event(&SEARCH_RESULTS)
        .bridge_event(&MEASURE_PROGRESS)
        .bridge_event(&FOLDER_COUNTS)
        .bridge_event(&NETWORK_CHANGED)
        .bridge_event(&NETWORK_ASK)
        .bridge_event(&CLOUD_CHANGED)
        .bridge_event(&CLOUD_SIGN_IN)
        .bridge_event(&FILE_ACTIONS_CHANGED)
        .bridge_event(&CLOSE_ASKED)
        .bridge_event(&ENCRYPTION_TOUCH)
}
