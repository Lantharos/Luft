use std::io;

use luft_files::removal;

use super::place::Place;

pub fn remove(place: &Place) -> io::Result<()> {
    removal::remove_in(place.folder(), &place.name, &mut || Ok(()))
}
