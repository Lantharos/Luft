use std::io::BufRead;

use anyhow::Result;

use crate::system::secrets::secret::Secret;

const ANSWER_ROOM: usize = 4096;

fn read(input: &mut impl BufRead) -> std::io::Result<Secret> {
    let mut answer = Vec::with_capacity(ANSWER_ROOM);
    input.read_until(b'\n', &mut answer)?;
    while matches!(answer.last(), Some(b'\n' | b'\r')) {
        answer.pop();
    }
    Ok(Secret::new(answer))
}

/// Secrets given on stdin, one per line.
pub fn piped(count: usize) -> Result<Vec<Secret>> {
    let mut stdin = std::io::stdin().lock();
    (0..count).map(|_| Ok(read(&mut stdin)?)).collect()
}
