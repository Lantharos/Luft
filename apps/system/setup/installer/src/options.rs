use std::path::PathBuf;

use clap::{Parser, Subcommand};

#[derive(Parser)]
#[command(about = "Installs Luft from the live system and finishes first-run setup")]
pub struct Options {
    #[command(subcommand)]
    pub command: Option<Command>,
    /// Where to read the images to install from and how to start them.
    #[arg(long, default_value = "/usr/lib/installer/install.toml")]
    pub config: PathBuf,
    /// Where an installed system remembers that its first-run setup is pending.
    #[arg(long, default_value = "/var/lib/installer")]
    pub state_dir: PathBuf,
    /// Where the live system started from, with Meet Luft's notes when it came from Windows.
    #[arg(long, default_value = "/run/initramfs/live")]
    pub live_medium: PathBuf,
    /// Where to assemble the new system while installing.
    #[arg(long, default_value = "/run/installer/target")]
    pub target: PathBuf,
}

#[derive(Subcommand, Clone, Copy)]
pub enum Command {
    /// Counts this start toward first-run setup's limit, and ends setup once it's reached.
    ExpireSetup,
    /// Makes the account that sets up a computer without an owner, before the login screen starts.
    PrepareSetup,
}
