use std::path::PathBuf;

use anyhow::Result;
use clap::{Parser, Subcommand};
use luft_migration::{
    Stage,
    offline::{self, Source},
};
use uuid::Uuid;

#[derive(Parser)]
#[command(about = "Relocate an encrypted Luft installation in the offline startup image")]
struct Args {
    /// EFI system partition on the same drive
    #[arg(long)]
    boot: PathBuf,
    #[command(subcommand)]
    action: Action,
}

#[derive(Subcommand)]
enum Action {
    /// Prepare Btrfs, persist the journal on EFI and move the volume
    Begin {
        partition: PathBuf,
        /// Existing LUKS UUID
        uuid: Uuid,
        #[arg(long)]
        space_mib: u64,
    },
    /// Continue from the authenticated EFI journal
    Resume,
}

fn main() -> Result<()> {
    let args = Args::parse();
    let source = match args.action {
        Action::Begin {
            partition,
            uuid,
            space_mib,
        } => Some(Source {
            partition,
            uuid,
            space_mib,
        }),
        Action::Resume => None,
    };
    let mut last = None;
    offline::run(&args.boot, source, |stage| {
        let (step, done, total) = match stage {
            Stage::Prepared => ("prepared", 1, 1),
            Stage::Moving { done, total } => ("moving", done, total),
            Stage::Clearing { done, total } => ("clearing", done, total),
            Stage::BackupEntries => ("backup-entries", 1, 1),
            Stage::Backup => ("backup", 1, 1),
            Stage::PrimaryEntries => ("primary-entries", 1, 1),
        };
        let percent = (u128::from(done) * 100 / u128::from(total)) as u8;
        if last != Some((step, percent)) {
            println!("{step} {percent}");
            last = Some((step, percent));
        }
        Ok(())
    })?;
    println!("complete 100");
    Ok(())
}
