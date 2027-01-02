mod drives;
mod encryption;
mod images;
mod launch;
mod partitions;
mod space;
mod systems;
mod volumes;

use adler::{Builder, commands, events, topics};
use disks_lib::permission::unless_declined;

/// What the interface asks of the computer's drives.
pub fn backend(app: Builder) -> Builder {
    app.commands(commands![
        launch::opened_with,
        drives::measure_drives,
        drives::format_drive,
        drives::remove_drive,
        drives::start_selftest,
        drives::stop_selftest,
        volumes::mount,
        volumes::unmount,
        volumes::open_folder,
        volumes::rename_volume,
        volumes::mount_at_startup,
        volumes::check_volume,
        volumes::repair_volume,
        volumes::format_volume,
        volumes::delete_partition,
        encryption::unlock,
        encryption::lock,
        encryption::change_passphrase,
        encryption::remembers_passphrase,
        encryption::forget_passphrase,
        encryption::check_encryption,
        encryption::new_recovery_key,
        encryption::encrypt,
        encryption::format_encrypted,
        encryption::decrypt,
        encryption::set_up_unlocking,
        encryption::pause_encryption,
        encryption::resume_encryption,
        encryption::show_recovery_key,
        encryption::save_recovery_key,
        encryption::print_recovery_key,
        images::image_folder,
        images::choose_image_folder,
        images::choose_image,
        images::save_image,
        images::write_image,
        images::stop_image,
        images::dismiss_image,
        partitions::carry_out,
        partitions::stop_copy,
        partitions::partition_at,
        partitions::finish_move,
        systems::remove_system,
        systems::grow_luft,
        systems::preview_gift,
        systems::give_to_luft,
        systems::give_back,
        space::measure_folder,
        space::measure_luft,
        space::view_folder,
        space::move_to_trash,
        space::clean_up,
        space::show_in_files,
        space::stop_measuring,
    ])
    .topics(topics![
        drives::DRIVES,
        drives::FORMATS,
        encryption::PROTECTION,
        images::IMAGE,
        partitions::INTERRUPTED,
        space::SPACE,
        space::SYSROOT,
        systems::SYSTEMS,
    ])
    .events(events![images::IMAGE_FAILED])
    .setup(|app| {
        app.send(&space::SYSROOT, &disks_lib::space::sysroot());
        drives::follow(&app);
        encryption::follow(&app);
        images::manage(&app);
        partitions::manage(&app);
        space::manage(&app);
        Ok(())
    })
}

/// Whether something was done, rather than declined when it took a password.
fn done(result: Result<(), String>) -> Result<bool, String> {
    Ok(unless_declined(result)?.is_some())
}
