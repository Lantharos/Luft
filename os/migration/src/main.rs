use std::path::PathBuf;

use anyhow::{Context, Result};
use clap::Parser;
use luft_migration::{offline::Action, run};

#[derive(Parser)]
#[command(about = "Relocate an encrypted Luft installation in the offline startup image")]
struct Args {
    /// EFI system partition on the same drive
    #[arg(long)]
    boot: Option<PathBuf>,
    #[command(subcommand)]
    action: Option<Action>,
}

fn main() -> Result<()> {
    let args = Args::parse();
    match args.action {
        Some(action) => run(&args.boot.context("Missing EFI partition")?, action, |_| {
            Ok(())
        }),
        None => luft_migration::startup::run(args.boot),
    }
}
