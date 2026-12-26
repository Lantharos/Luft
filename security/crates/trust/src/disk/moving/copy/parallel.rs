use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};

use anyhow::Result;

/// Runs `work` on every item across the processors, and returns what it had to say about some.
pub(super) fn each<T: Sync, S, R: Send>(
    items: &[T],
    state: impl Fn() -> S + Sync,
    work: impl Fn(&mut S, &T) -> Result<Option<R>> + Sync,
) -> Result<Vec<(usize, R)>> {
    let next = AtomicUsize::new(0);
    let failed = AtomicBool::new(false);
    let run = || -> Result<Vec<(usize, R)>> {
        let mut state = state();
        let mut found = Vec::new();
        while !failed.load(Ordering::Relaxed) {
            let index = next.fetch_add(1, Ordering::Relaxed);
            let Some(item) = items.get(index) else {
                break;
            };
            let result = work(&mut state, item);
            if result.is_err() {
                failed.store(true, Ordering::Relaxed);
            }
            found.extend(result?.map(|result| (index, result)));
        }
        Ok(found)
    };
    let workers = std::thread::available_parallelism()?.get().min(items.len());
    std::thread::scope(|scope| {
        let workers: Vec<_> = (0..workers).map(|_| scope.spawn(run)).collect();
        let mut all = Vec::new();
        for worker in workers {
            all.append(&mut worker.join().expect("copy worker")?);
        }
        Ok(all)
    })
}
