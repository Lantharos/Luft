use std::path::PathBuf;

use anyhow::Result;
use clap::Parser;
use luft_migration::{offline::Action, run};

#[derive(Parser)]
#[command(about = "Relocate an encrypted Luft installation in the offline startup image")]
struct Args {
    /// EFI system partition on the same drive
    #[arg(long)]
    boot: PathBuf,
    #[command(subcommand)]
    action: Action,
}

fn main() -> Result<()> {
    let args = Args::parse();
    run(&args.boot, args.action, |_| Ok(()))
}
