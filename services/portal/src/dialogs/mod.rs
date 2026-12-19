mod account;
mod app_chooser;
mod email;
mod launcher;
mod print;
mod roof;
mod usb;
mod wallpaper;

use std::rc::Rc;

use gio::glib::{self, Variant};

use crate::portal::{Results, register, respond};

type Call = fn(&gio::DBusConnection, &str, &Variant, gio::DBusMethodInvocation);

struct Served {
    xml: &'static str,
    interface: &'static str,
    properties: &'static [(&'static str, u32)],
    call: Call,
}

pub fn register_all(connection: &gio::DBusConnection) -> anyhow::Result<()> {
    let served = [
        Served {
            xml: launcher::XML,
            interface: launcher::INTERFACE,
            properties: &[("SupportedLauncherTypes", 3), ("version", 1)],
            call: launcher::call,
        },
        Served {
            xml: account::XML,
            interface: account::INTERFACE,
            properties: &[],
            call: account::call,
        },
        Served {
            xml: app_chooser::XML,
            interface: app_chooser::INTERFACE,
            properties: &[],
            call: app_chooser::call,
        },
        Served {
            xml: usb::XML,
            interface: usb::INTERFACE,
            properties: usb::PROPERTIES,
            call: usb::call,
        },
        Served {
            xml: wallpaper::XML,
            interface: wallpaper::INTERFACE,
            properties: &[],
            call: wallpaper::call,
        },
        Served {
            xml: email::XML,
            interface: email::INTERFACE,
            properties: &[],
            call: email::call,
        },
    ];
    for Served {
        xml,
        interface,
        properties,
        call,
    } in served
    {
        let caller = connection.clone();
        register(
            connection,
            xml,
            interface,
            move |method, parameters, invocation| call(&caller, method, &parameters, invocation),
            properties,
        )?;
    }
    let printing = Rc::new(print::Print::new(connection.clone()));
    register(
        connection,
        print::XML,
        print::INTERFACE,
        move |method, parameters, invocation| printing.call(method, &parameters, invocation),
        &[],
    )?;
    Ok(())
}

fn answer(
    invocation: gio::DBusMethodInvocation,
    asked: impl Future<Output = (u32, Results)> + 'static,
) {
    glib::spawn_future_local(async move {
        let (code, results) = asked.await;
        respond(invocation, code, results);
    });
}
