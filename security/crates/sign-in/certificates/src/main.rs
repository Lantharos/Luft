use std::fs;
use std::path::PathBuf;
use std::process::ExitCode;
use std::time::SystemTime;

use luft_sign_in_certificates::{chain, mds};

const USAGE: &str = "Usage: luft-fido-metadata BLOB ROOT FOLDER

Checks that the FIDO Alliance's Metadata Service signed BLOB with a certificate the
root certificate in ROOT (PEM) vouches for, and writes what it says about each model
of FIDO2 security key into FOLDER, one file per AAGUID.";

fn run(blob: PathBuf, root: PathBuf, folder: PathBuf) -> Result<String, String> {
    let read = |path: &PathBuf| {
        fs::read_to_string(path)
            .map_err(|error| format!("Couldn't read {}: {error}", path.display()))
    };
    let root = chain::parse_pem(&read(&root)?).ok_or("The root certificate doesn't read")?;
    let blob = mds::read(&read(&blob)?, &root, SystemTime::now())?;
    fs::create_dir_all(&folder).map_err(|error| error.to_string())?;
    for (aaguid, model) in &blob.models {
        model
            .save(&folder, aaguid)
            .map_err(|error| error.to_string())?;
    }
    Ok(format!(
        "Blob {} lists {} models of security key",
        blob.number,
        blob.models.len()
    ))
}

fn main() -> ExitCode {
    let arguments: Vec<PathBuf> = std::env::args_os().skip(1).map(PathBuf::from).collect();
    let [blob, root, folder] = <[PathBuf; 3]>::try_from(arguments).unwrap_or_else(|_| {
        eprintln!("{USAGE}");
        std::process::exit(2)
    });
    match run(blob, root, folder) {
        Ok(said) => {
            println!("{said}");
            ExitCode::SUCCESS
        }
        Err(error) => {
            eprintln!("{error}");
            ExitCode::FAILURE
        }
    }
}
