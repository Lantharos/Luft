use super::*;

impl Installer {
    pub(super) async fn take_survey(
        &self,
        connection: &Connection,
        header: &Header<'_>,
    ) -> Result<String, Error> {
        polkit::authorize(connection, header, INSTALL).await?;
        let _activity = self.idle.hold();
        let config = self.config.clone();
        let handoff = self.meet.clone();
        let scratch = self.options.target.with_extension("moving-box");
        Self::blocking(move || {
            let survey =
                survey::take(&config, handoff.as_ref(), &scratch).map_err(anyhow::Error::msg)?;
            Ok(serde_json::to_string(&survey.found)?)
        })
        .await
    }

    pub(super) async fn start_install(
        &self,
        request: String,
        connection: &Connection,
        header: &Header<'_>,
        server: &ObjectServer,
    ) -> Result<(), Error> {
        polkit::authorize(connection, header, INSTALL).await?;
        let request = Zeroizing::new(request);
        let mut request: InstallPlan = serde_json::from_str(&request).map_err(|error| {
            Error::Failed(t!(
                L10N,
                "installer-request-invalid",
                error = error.to_string()
            ))
        })?;
        let image = self.config.image(&request.variant)?;
        let organization = request
            .organization
            .as_deref()
            .map(luft_organization::Enrollment::read)
            .transpose()
            .map_err(|error| Error::Failed(error.to_string()))?;
        let requirements = install::configure::organization::requirements(organization.as_ref());
        let protection = match (request.for_someone_else, request.encryption.take()) {
            (true, _) => Some(Protection::Temporary),
            (false, encryption) => encryption.map(Protection::Owner),
        };
        let config = self.config.clone();
        let handoff = self.meet.clone();
        let scratch = self.options.target.with_extension("moving-box");
        let (destination, windows) = Self::blocking(move || {
            let survey =
                survey::take(&config, handoff.as_ref(), &scratch).map_err(anyhow::Error::msg)?;
            let destination = plan::resolve(&survey, &request.target)?;
            let windows = match destination {
                Destination::Partitions(ref plan) => {
                    Windows::staying(&survey, plan, request.windows)
                }
                Destination::Replace(_) => Vec::new(),
            };
            Ok((destination, windows))
        })
        .await?;
        let private = matches!(destination, Destination::Partitions(_))
            && !matches!(protection, Some(Protection::Temporary));
        if requirements.needs_recovery() && !private {
            return Err(Error::Managed(t!(L10N, "installer-managed-layout")));
        }
        if requirements.needs_encryption() && !private && protection.is_none() {
            return Err(Error::managed());
        }
        if requirements.trusted_startup_required {
            install::configure::trust::check_startup().await?;
        }
        if self.started.swap(true, Ordering::SeqCst) {
            return Err(Error::Busy(t!(L10N, "installer-busy")));
        }
        let box_code = self.box_code.lock().expect("box code lock").clone();
        let keeps_account = matches!(destination, Destination::Replace(_));
        self.answers
            .begin(private, keeps_account, requirements.needs_recovery());
        let (sender, updates) = watch::channel(Status::idle());
        let installer = server.interface::<_, Installer>(PATH).await?;
        tokio::spawn(forward(installer, updates));
        let (options, answers, idle, meet, started, erased) = (
            self.options.clone(),
            self.answers.clone(),
            self.idle.clone(),
            self.meet.clone(),
            self.started.clone(),
            self.erased.clone(),
        );
        tokio::spawn(async move {
            let _activity = idle.hold();
            let installed = tokio::task::spawn_blocking(move || {
                let job = Job {
                    image: &image,
                    destination,
                    target: &options.target,
                    answers: &answers,
                    windows,
                    meet,
                    protection,
                    box_code: box_code.as_deref().and_then(|code| Code::parse(code)),
                    organization,
                    erased: &erased,
                };
                install::run(job, |status| {
                    let _ = sender.send(status);
                })
            })
            .await;
            if !installed.unwrap_or(false) {
                started.store(false, Ordering::SeqCst);
            }
            std::future::pending::<()>().await;
        });
        Ok(())
    }

    pub(super) async fn unpack_code(
        &self,
        code: String,
        connection: &Connection,
        header: &Header<'_>,
    ) -> Result<String, Error> {
        polkit::authorize(connection, header, INSTALL).await?;
        let _activity = self.idle.hold();
        let code = Zeroizing::new(code);
        let handoff = self.meet.clone();
        let scratch = self.options.target.with_extension("moving-box");
        let typed = code.clone();
        let opened = Self::blocking(move || {
            let handoff = handoff.with_context(|| t!(L10N, "installer-box-unopened"))?;
            let found = meet::open(&handoff, &scratch, &meet::parse_code(&typed)?)?;
            Ok(serde_json::to_string(&found)?)
        })
        .await?;
        *self.box_code.lock().expect("box code lock") = Some(code);
        Ok(opened)
    }

    pub(super) async fn take_settings(
        &self,
        regional: String,
        connection: &Connection,
        header: &Header<'_>,
    ) -> Result<(), Error> {
        polkit::authorize(connection, header, INSTALL).await?;
        self.answers.set_regional(parsed(&regional)?);
        Ok(())
    }

    pub(super) async fn take_account(
        &self,
        name: String,
        full_name: String,
        password: String,
        recovery_key: String,
        connection: &Connection,
        header: &Header<'_>,
    ) -> Result<(), Error> {
        polkit::authorize(connection, header, INSTALL).await?;
        let account = Account {
            name,
            full_name,
            password: Zeroizing::new(password),
            recovery_key: Zeroizing::new(recovery_key),
        };
        if matches!(self.current().stage, Stage::Configuring | Stage::Finished) {
            return Err(Error::Busy(t!(L10N, "installer-account-exists")));
        }
        self.answers.set_account(account)?;
        Ok(())
    }
}
