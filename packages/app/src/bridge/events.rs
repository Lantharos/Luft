use std::sync::{Arc, OnceLock};

use sabine::{AppEvent, BridgeEventEmitter, Bytes, WindowRegions};
use serde::Serialize;

#[derive(Clone, Default)]
pub struct Events(Arc<OnceLock<BridgeEventEmitter>>);

impl Events {
    pub fn attach(&self, emitter: BridgeEventEmitter) {
        let _ = self.0.set(emitter);
    }

    pub fn emit<T: Serialize>(&self, event: AppEvent<T>, payload: T) -> bool {
        self.0
            .get()
            .is_some_and(|emitter| emitter.send(&event, &payload))
    }

    pub fn set_square_corners(&self, square: bool) -> bool {
        self.0
            .get()
            .is_some_and(|emitter| emitter.set_square_corners(square))
    }

    pub fn set_regions(&self, regions: &WindowRegions) -> bool {
        self.0
            .get()
            .is_some_and(|emitter| emitter.set_regions(regions))
    }

    pub fn emit_bytes(&self, event: AppEvent<Bytes>, bytes: &[u8]) -> bool {
        self.0
            .get()
            .is_some_and(|emitter| emitter.send_bytes(&event, bytes))
    }
}
