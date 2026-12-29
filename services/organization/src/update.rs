use std::fs;

use luft_organization::{Enrollment, Error, IMAGE_ENROLLMENT, Membership, Updated};

fn say(updated: Updated, name: &str) {
    match updated {
        Updated::Joined => println!("Joined {name}"),
        Updated::Changed => println!("Took {name}'s newer policy"),
        Updated::Rotated => println!("Took {name}'s new key and its policy"),
        Updated::Unchanged => println!("{name}'s policy is up to date"),
        Updated::Left => println!("Left {name}, which released this computer"),
    }
}

/// Joins the organization this Luft was built for, or takes the policy it carries when that
/// is newer than the computer's.
pub fn image() -> Result<(), Error> {
    let enrollment = Enrollment::open(&fs::read_to_string(IMAGE_ENROLLMENT)?)?;
    if !enrollment.mistakes.is_empty() {
        eprintln!(
            "Leaving out part of the policy in {IMAGE_ENROLLMENT}: {}",
            enrollment.mistakes.join("; ")
        );
    }
    let name = enrollment.name.clone();
    match Membership::system().join(enrollment) {
        Err(Error::Older) => Ok(()),
        updated => updated.map(|updated| say(updated, &name)),
    }
}

/// Fetches the organization's newest file from its address and takes it.
pub fn fetch() -> Result<(), Error> {
    let membership = Membership::system();
    let current = membership.current().ok_or(Error::NotMember)?;
    let text = luft_organization::fetch(&current.address)?;
    let updated = membership.update(&text, &luft_organization::computer()?)?;
    say(updated, &current.name);
    Ok(())
}
