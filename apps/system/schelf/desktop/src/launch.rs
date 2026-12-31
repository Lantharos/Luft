use luft_app::Activation;
use luft_app::launch::TOKEN_VARIABLES;
use luft_software::apps::{folder, program};
use serde::{Deserialize, Serialize};

use crate::library::program::run;

const PAGE_SCHEME: &str = "schelf:";

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Installing {
    pub path: String,
    pub run_error: Option<String>,
}

#[derive(Serialize, Deserialize)]
pub struct Launch {
    pub token: Option<String>,
    pub page: Option<String>,
    pub installers: Vec<Installing>,
    show_main: bool,
}

impl Launch {
    pub fn current(preview: bool) -> Option<Self> {
        let request = Self::prepare(&Activation::current_process(), token(), preview);
        (request.show_main || !request.installers.is_empty()).then_some(request)
    }

    fn prepare(activation: &Activation, token: Option<String>, preview: bool) -> Self {
        let page = activation
            .arguments()
            .iter()
            .find(|arg| arg.starts_with(PAGE_SCHEME))
            .cloned();
        let mut show_main = true;
        let mut installers = Vec::new();
        for file in activation
            .arguments()
            .iter()
            .filter(|argument| !argument.starts_with(PAGE_SCHEME))
            .filter_map(|argument| activation.path(argument))
            .filter(|path| path.is_file() || folder::is_app(path))
        {
            show_main = page.is_some();
            let path = file.to_string_lossy().into_owned();
            let run_error = if !preview && program::allowed(&file) {
                match run(&path, token.as_deref()) {
                    Ok(()) => continue,
                    Err(error) => Some(error),
                }
            } else {
                None
            };
            installers.push(Installing { path, run_error });
        }
        Self {
            token,
            page,
            installers,
            show_main,
        }
    }
}

fn token() -> Option<String> {
    TOKEN_VARIABLES
        .iter()
        .find_map(|variable| std::env::var(variable).ok())
        .filter(|token| !token.is_empty())
}
