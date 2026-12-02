import GLib from 'gi://GLib';

export const newId = () => GLib.uuid_string_random().slice(0, 8);
