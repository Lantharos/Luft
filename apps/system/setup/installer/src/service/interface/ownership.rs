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
        connection: &Connection,
        header: &Header<'_>,
    ) -> Result<(), Error> {
        let account = Account {
            name,
            full_name,
            password: Zeroizing::new(password),
            recovery_key: Zeroizing::new(recovery_key),
        };
        self.setup_app_user(connection, header).await?;
        if phase::detect(&self.options.state_dir) != Phase::Unclaimed {
            return Err(Error::not_authorized());
        }
        let regional = parsed(&regional)?;
        let _activity = self.idle.hold();
        let _claiming = self.claiming.lock().await;
        let scratch = self.scratch();
        Self::blocking(move || unclaimed::claim(&regional, &account, &scratch)).await?;
        self.soon(unclaimed::restart);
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
        Self::blocking(unclaimed::erase).await?;
        self.soon(unclaimed::restart);
        Ok(())
    }
}
