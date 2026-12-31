use std::future::Future;

use tokio::task::JoinHandle;

#[cfg(feature = "sabine")]
fn runtime() -> &'static tokio::runtime::Handle {
    luft_dbus::runtime::adopt(sabine::async_runtime)
}

#[cfg(not(feature = "sabine"))]
use luft_dbus::runtime::handle as runtime;

/// Runs `task` in the background on the app's async runtime.
pub fn spawn<F>(task: F) -> JoinHandle<F::Output>
where
    F: Future + Send + 'static,
    F::Output: Send + 'static,
{
    runtime().spawn(task)
}

/// Waits for `future` on the app's async runtime, from code that can't be
/// async, such as a synchronous bridge command. Never call it from async code.
pub fn block_on<F: Future>(future: F) -> F::Output {
    runtime().block_on(future)
}
