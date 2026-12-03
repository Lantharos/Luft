use super::*;

const MESSAGE: &[u8] = b"index/v1/catalog.json";

fn halves(signature: &Signature) -> (&[u8], &[u8]) {
    signature.as_bytes().split_at(ED25519_SIGNATURE)
}

fn joined(ed25519: &[u8], ml_dsa: &[u8]) -> Signature {
    Signature::from_parts(ed25519, ml_dsa).unwrap()
}

#[test]
fn a_signature_holds_for_its_key_and_message_only() {
    let key = SecretKey::generate();
    let signature = key.sign(MESSAGE);
    assert!(key.public().verify(MESSAGE, &signature));
    assert!(!key.public().verify(b"index/v1/catalog.json ", &signature));
    assert!(!SecretKey::generate().public().verify(MESSAGE, &signature));
}

#[test]
fn either_half_altered_is_refused() {
    let key = SecretKey::generate();
    let signature = key.sign(MESSAGE);
    for at in [0, ED25519_SIGNATURE - 1, ED25519_SIGNATURE, SIGNATURE - 1] {
        let mut altered = signature.0;
        altered[at] ^= 1;
        assert!(!key.public().verify(MESSAGE, &Signature(altered)), "{at}");
    }
}

#[test]
fn one_good_half_with_the_other_forged_is_refused() {
    let key = SecretKey::generate();
    let forger = SecretKey::generate();
    let signature = key.sign(MESSAGE);
    let (ed25519, ml_dsa) = halves(&signature);
    let forged = forger.sign(MESSAGE);
    let (forged_ed25519, forged_ml_dsa) = halves(&forged);
    assert!(
        !key.public()
            .verify(MESSAGE, &joined(ed25519, forged_ml_dsa))
    );
    assert!(
        !key.public()
            .verify(MESSAGE, &joined(forged_ed25519, ml_dsa))
    );
    assert!(
        !key.public()
            .verify(MESSAGE, &joined(ed25519, &[0; ML_DSA_SIGNATURE]))
    );
    assert!(
        !key.public()
            .verify(MESSAGE, &joined(&[0; ED25519_SIGNATURE], ml_dsa))
    );
}

#[test]
fn halves_of_signatures_over_different_messages_dont_combine() {
    let key = SecretKey::generate();
    let other = key.sign(b"trust/v1/revocations.json");
    let signature = key.sign(MESSAGE);
    let (ed25519, _) = halves(&signature);
    let (_, other_ml_dsa) = halves(&other);
    assert!(!key.public().verify(MESSAGE, &joined(ed25519, other_ml_dsa)));
}

#[test]
fn a_key_made_of_halves_of_two_keys_is_no_one_s_key() {
    let (first, second) = (SecretKey::generate(), SecretKey::generate());
    let mut mixed = first.public().0;
    mixed[ED25519_PUBLIC..].copy_from_slice(&second.public().0[ED25519_PUBLIC..]);
    let mixed = PublicKey::from_bytes(&mixed).unwrap();
    assert!(!mixed.verify(MESSAGE, &first.sign(MESSAGE)));
    assert!(!mixed.verify(MESSAGE, &second.sign(MESSAGE)));
}

#[test]
fn keys_and_signatures_read_back_from_text() {
    let key = SecretKey::generate();
    let again = SecretKey::read(&key.text()).unwrap();
    assert_eq!(again.public(), key.public());
    assert_eq!(PublicKey::read(&key.public().text()), Some(key.public()));
    let signature = Signature::read(&again.sign(MESSAGE).text()).unwrap();
    assert!(key.public().verify(MESSAGE, &signature));
    assert!(Signature::read(&STANDARD.encode([0; SIGNATURE - 1])).is_none());
    assert!(PublicKey::read(&STANDARD.encode([0; PUBLIC + 1])).is_none());
}
