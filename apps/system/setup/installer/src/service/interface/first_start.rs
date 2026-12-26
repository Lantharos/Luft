use super::*;

impl Installer {
    pub(super) async fn end_first_boot(
        &self,
        connection: &Connection,
        header: &Header<'_>,
    ) -> Result<(), Error> {
        polkit::authorize(connection, header, FINISH).await?;
        let state_dir = self.options.state_dir.clone();
        let Some(user) = phase::pending_user(&state_dir) else {
            return Err(Error::not_authorized());
        };
        let pending = uid_of(&user);
        if pending.is_none() || pending != luft_identity::caller::uid(connection, header).await? {
            return Err(Error::not_authorized());
        }
        let _activity = self.idle.hold();
        Self::blocking(move || first_boot::finish(&state_dir)).await
    }

    pub(super) async fn hand_over(
        &self,
        connection: &Connection,
        header: &Header<'_>,
    ) -> Result<(), Error> {
        self.setup_app_user(connection, header).await?;
        if phase::detect(&self.options.state_dir) != Phase::Handover {
            return Err(Error::not_authorized());
        }
        let _activity = self.idle.hold();
        let (state_dir, scratch) = (self.options.state_dir.clone(), self.scratch());
        Self::blocking(move || unclaimed::leave_to_owner(&state_dir, &scratch)).await
    }

    pub(super) async fn keep_network_type(
        &self,
        network: OwnedObjectPath,
        kind: String,
        connection: &Connection,
        header: &Header<'_>,
    ) -> Result<(), Error> {
        self.setup_app_user(connection, header).await?;
        let _activity = self.idle.hold();
        zbus::Proxy::new(connection, FIREWALL, FIREWALL_PATH, FIREWALL)
            .await?
            .call::<_, _, ()>("SetNetworkType", &(network, kind))
            .await
            .map_err(|error| {
                Error::Failed(
                    luft_dbus::error_message(&error)
                        .map_or_else(|| error.to_string(), str::to_owned),
                )
            })
    }

    pub(super) async fn add_signing_key(
        &self,
        connection: &Connection,
        header: &Header<'_>,
    ) -> Result<String, Error> {
        self.setup_app_user(connection, header).await?;
        let _activity = self.idle.hold();
        luft_trust::call(&TRUST, "EnrollSigningKey", &())
            .await
            .map_err(Error::Failed)
    }

    pub(super) async fn add_fingerprint(
        &self,
        finger: String,
        connection: &Connection,
        header: &Header<'_>,
        emitter: SignalEmitter<'_>,
    ) -> Result<(), Error> {
        let user = self.setup_app_user(connection, header).await?;
        let mut enrollment = self.enrollment.lock().await;
        if let Some(previous) = enrollment.take() {
            previous.end().await;
        }
        let enrolling = Enrolling::start(connection, &user, &finger)
            .await
            .map_err(Error::relayed)?;
        *enrollment = Some(
            setup::follow(
                connection,
                header,
                enrolling,
                emitter.into_owned(),
                self.idle.clone(),
            )
            .await?,
        );
        Ok(())
    }

    pub(super) async fn add_security_key(
        &self,
        pin: String,
        connection: &Connection,
        header: &Header<'_>,
    ) -> Result<String, Error> {
        let pin = Zeroizing::new(pin);
        let user = self.setup_app_user(connection, header).await?;
        if phase::detect(&self.options.state_dir) != Phase::FirstBoot {
            return Err(Error::not_authorized());
        }
        let uid = uid_of(&user).ok_or_else(Error::not_authorized)?;
        let _activity = self.idle.hold();
        zbus::Proxy::new(connection, SIGN_IN, SIGN_IN_PATH, SIGN_IN)
            .await?
            .call("AddSecurityKeyFor", &(uid, pin.as_str()))
            .await
            .map_err(Error::ZBus)
    }

    pub(super) async fn end_fingerprint(
        &self,
        connection: &Connection,
        header: &Header<'_>,
    ) -> Result<(), Error> {
        self.setup_app_user(connection, header).await?;
        if let Some(enrollment) = self.enrollment.lock().await.take() {
            enrollment.end().await;
        }
        Ok(())
    }
}
