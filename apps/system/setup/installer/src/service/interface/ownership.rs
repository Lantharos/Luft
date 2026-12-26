use super::*;

impl Installer {
    #[allow(clippy::too_many_arguments)]
    pub(super) async fn make_owned(
        &self,
        regional: String,
        name: String,
        full_name: String,
        password: String,
        recovery_key: String,
        passphrase: String,
        connection: &Connection,
        header: &Header<'_>,
    ) -> Result<(), Error> {
        let (recovery_key, passphrase) = (Zeroizing::new(recovery_key), Zeroizing::new(passphrase));
        let account = Account {
            name,
            full_name,
            password: Zeroizing::new(password),
            recovery_key: Zeroizing::default(),
        };
        self.setup_app_user(connection, header).await?;
        if phase::detect(&self.options.state_dir) != Phase::Unclaimed {
            return Err(Error::not_authorized());
        }
        let regional = parsed(&regional)?;
        let _activity = self.idle.hold();
        let state_dir = self.options.state_dir.clone();
        let account = Self::blocking(move || {
            unclaimed::prepare(&state_dir, &account)?;
            Ok(account)
        })
        .await?;
        luft_trust::call::<_, ()>(
            &TRUST,
            "ClaimSystemDisk",
            &(recovery_key.as_str(), passphrase.as_str()),
        )
        .await
        .map_err(Error::Failed)?;
        let state_dir = self.options.state_dir.clone();
        Self::blocking(move || unclaimed::claim(&state_dir, &regional, &account)).await?;
        self.soon(unclaimed::start_owner_session);
        Ok(())
    }

    pub(super) async fn erase_for_new_owner(
        &self,
        connection: &Connection,
        header: &Header<'_>,
    ) -> Result<(), Error> {
        if Policy::load().erase.allowed == Some(Erasing::NoOne) {
            return Err(Error::managed());
        }
        polkit::authorize(connection, header, ERASE).await?;
        if phase::detect(&self.options.state_dir) != Phase::Installed {
            return Err(Error::not_authorized());
        }
        let _activity = self.idle.hold();
        let scratch = self.scratch();
        Self::blocking(move || erase::prepare(&scratch)).await?;
        self.soon(erase::restart);
        Ok(())
    }
}
