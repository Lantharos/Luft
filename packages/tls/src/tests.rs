use std::sync::Arc;

use rustls::client::danger::{HandshakeSignatureValid, ServerCertVerified, ServerCertVerifier};
use rustls::crypto::aws_lc_rs::kx_group;
use rustls::crypto::{SupportedKxGroup, verify_tls12_signature, verify_tls13_signature};
use rustls::pki_types::{CertificateDer, PrivateKeyDer, PrivatePkcs8KeyDer, ServerName, UnixTime};
use rustls::{
    ClientConfig, ClientConnection, DigitallySignedStruct, Error, NamedGroup, ServerConfig,
    ServerConnection, SignatureScheme,
};

use super::{Peer, provider};

#[derive(Debug)]
struct Anything;

impl ServerCertVerifier for Anything {
    fn verify_server_cert(
        &self,
        _: &CertificateDer<'_>,
        _: &[CertificateDer<'_>],
        _: &ServerName<'_>,
        _: &[u8],
        _: UnixTime,
    ) -> Result<ServerCertVerified, Error> {
        Ok(ServerCertVerified::assertion())
    }

    fn verify_tls12_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, Error> {
        verify_tls12_signature(
            message,
            cert,
            dss,
            &provider(Peer::Anyone).signature_verification_algorithms,
        )
    }

    fn verify_tls13_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, Error> {
        verify_tls13_signature(
            message,
            cert,
            dss,
            &provider(Peer::Anyone).signature_verification_algorithms,
        )
    }

    fn supported_verify_schemes(&self) -> Vec<SignatureScheme> {
        provider(Peer::Anyone)
            .signature_verification_algorithms
            .supported_schemes()
    }
}

fn server(groups: Vec<&'static dyn SupportedKxGroup>) -> ServerConnection {
    let certified = rcgen::generate_simple_self_signed(["luft.test".to_owned()]).unwrap();
    let key = PrivateKeyDer::Pkcs8(PrivatePkcs8KeyDer::from(
        certified.signing_key.serialize_der(),
    ));
    let mut crypto = (*provider(Peer::Anyone)).clone();
    crypto.kx_groups = groups;
    let config = ServerConfig::builder_with_provider(Arc::new(crypto))
        .with_safe_default_protocol_versions()
        .unwrap()
        .with_no_client_auth()
        .with_single_cert(vec![certified.cert.der().clone()], key)
        .unwrap();
    ServerConnection::new(Arc::new(config)).unwrap()
}

fn handshake(peer: Peer, groups: Vec<&'static dyn SupportedKxGroup>) -> Result<NamedGroup, Error> {
    let config = ClientConfig::builder_with_provider(provider(peer))
        .with_safe_default_protocol_versions()
        .unwrap()
        .dangerous()
        .with_custom_certificate_verifier(Arc::new(Anything))
        .with_no_client_auth();
    let mut client =
        ClientConnection::new(Arc::new(config), "luft.test".try_into().unwrap()).unwrap();
    let mut server = server(groups);
    while client.is_handshaking() || server.is_handshaking() {
        let mut wire = Vec::new();
        client.write_tls(&mut wire).unwrap();
        server.read_tls(&mut wire.as_slice()).unwrap();
        server.process_new_packets()?;
        wire.clear();
        server.write_tls(&mut wire).unwrap();
        client.read_tls(&mut wire.as_slice()).unwrap();
        client.process_new_packets()?;
    }
    Ok(client.negotiated_key_exchange_group().unwrap().name())
}

#[test]
fn luft_servers_agree_on_a_hybrid_group() {
    assert_eq!(
        handshake(Peer::Luft, vec![kx_group::X25519, kx_group::X25519MLKEM768]),
        Ok(NamedGroup::X25519MLKEM768)
    );
}

#[test]
fn luft_servers_without_one_are_refused() {
    assert!(handshake(Peer::Luft, vec![kx_group::X25519, kx_group::SECP256R1]).is_err());
}

#[test]
fn other_servers_get_post_quantum_first_and_classic_after() {
    assert_eq!(
        handshake(
            Peer::Anyone,
            vec![kx_group::X25519MLKEM768, kx_group::X25519]
        ),
        Ok(NamedGroup::X25519MLKEM768)
    );
    assert_eq!(
        handshake(Peer::Anyone, vec![kx_group::X25519]),
        Ok(NamedGroup::X25519)
    );
}

#[test]
fn knows_luft_servers_by_their_domain() {
    for url in [
        "https://schelf.store/api/v1/search",
        "https://dl.schelf.store/apps/tide.AppImage",
        "https://get.luft.computer/stable/notes/2.json",
        "https://app.pult.sh/api/clients/luft/crashes",
        "https://user@LUFT.computer.:443/",
    ] {
        assert_eq!(Peer::of(url), Peer::Luft, "{url}");
    }
    for url in [
        "https://api.github.com/repos/Lantharos/Sabine",
        "https://notschelf.store/",
        "https://schelf.store.example.com/",
        "https://example.com/?next=https://luft.computer",
        "https://luft.computer@example.com/",
    ] {
        assert_eq!(Peer::of(url), Peer::Anyone, "{url}");
    }
}
