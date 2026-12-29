## Shared buttons

settings-protection-cancel = Cancelar
settings-protection-close = Cerrar
settings-protection-restart = Reiniciar
settings-protection-remove = Quitar
settings-protection-turn-on = Activar
settings-protection-set-up = Configurar

## Privacy: screen lock

settings-privacy-screen-lock = Bloqueo de pantalla
settings-privacy-screen-off = La pantalla se apaga
settings-privacy-screen-off-never = Nunca
settings-privacy-lock-when-off = Bloquear la pantalla cuando se apague
settings-privacy-lock-after = Bloquear tras
settings-privacy-lock-after-hint = Cuánto esperar después de que se apague la pantalla
settings-privacy-lock-immediately = Inmediatamente

## Privacy: location, camera and microphone

settings-privacy-app-access = Acceso de las apps
settings-privacy-location-services = Servicios de ubicación
settings-privacy-location-services-hint = Permite a las aplicaciones saber dónde estás, para mapas, el tiempo y la zona horaria
settings-privacy-camera-allow = Permitir que las aplicaciones usen la cámara
settings-privacy-microphone-allow = Permitir que las aplicaciones usen el micrófono

## Privacy: file history

settings-privacy-file-history = Historial de archivos
settings-privacy-remember-files = Recordar los archivos usados recientemente
settings-privacy-keep-history = Conservar el historial durante
settings-privacy-keep-forever = Siempre
settings-privacy-clear-history = Borrar el historial
settings-privacy-clear = Borrar
settings-privacy-clear-title = ¿Borrar el historial de archivos?
settings-privacy-clear-description = Las aplicaciones dejarán de mostrar los archivos que has abierto recientemente. Los archivos se quedan donde están.

## Privacy: trash and temporary files

settings-privacy-cleanup = Papelera y archivos temporales
settings-privacy-empty-trash = Vaciar la papelera automáticamente
settings-privacy-delete-temp = Eliminar archivos temporales automáticamente
settings-privacy-delete-temp-hint = Tus archivos de carpetas temporales que nada ha usado últimamente
settings-privacy-delete-after = Eliminar tras

## Security: summary at the top of the page

settings-security-protections = Protecciones
settings-security-protected = Tu dispositivo está protegido
settings-security-could-be-safer = Tu dispositivo podría estar más seguro
settings-security-not-encrypted-description = Su disco no está cifrado, así que cualquiera que lo saque puede leer tus archivos.
settings-security-firmware-ready-description = Hay actualizaciones de firmware para tu hardware listas en Actualizaciones.
settings-security-encrypted-secure-boot = Tu disco está cifrado y Secure Boot comprueba cómo arranca.
settings-security-encrypted = Tu disco está cifrado.

## Security: protections

settings-security-secure-boot = Secure Boot
settings-security-secure-boot-description = Solo el software de confianza puede arrancar este ordenador
settings-security-chip = Chip de seguridad
settings-security-chip-description = Protege las claves y comprueba cómo ha arrancado este ordenador
settings-firmware-updates-ready = Hay actualizaciones de firmware listas
settings-firmware-updates-count = { $count ->
    [one] { $count } actualización para tu hardware en Actualizaciones
   *[other] { $count } actualizaciones para tu hardware en Actualizaciones
}

## Security: signed startup

settings-security-signed-startup = Arranque firmado
settings-security-signed-startup-on = El menú de arranque y el sistema están firmados para este ordenador
settings-security-signed-startup-purpose = Solo deja arrancar el software firmado para este ordenador
settings-security-signed-startup-restart = Se empezará a usar cuando reinicies
settings-security-try-again = Reintentar

## Security: games with anti-cheat

settings-security-anti-cheat = Juegos con antitrampas
settings-security-anti-cheat-ready = Listo para juegos con antitrampas
settings-security-anti-cheat-removing = Quita las otras claves en la pantalla azul al reiniciar
settings-security-anti-cheat-luft-key = Epic aún tiene que añadir la clave de Luft a su lista
settings-security-anti-cheat-ready-description = Los juegos pueden comprobar cómo ha arrancado este ordenador

## Security: steps on the blue startup screen

settings-security-key-steps-remove = Quita las claves al reiniciar
settings-security-key-steps-remove-description = Después de reiniciar, una pantalla azul te preguntará si quieres quitar claves. Solo espera 10 segundos, así que pulsa cualquier tecla en cuanto aparezca.
settings-security-key-enter = Intro
settings-security-key-code = Código { $code }
settings-security-key-steps-remove-missed = Si se te pasa, el ordenador arrancará como siempre y podrás volver a intentarlo aquí.
settings-security-later = Más tarde
settings-security-restart-now = Reiniciar ahora

## Security: hardware security level

settings-security-hardware = Seguridad del hardware
settings-security-hardware-level-0 = Tu hardware tiene pocas de las protecciones que podría tener
settings-security-hardware-level-1 = Tu hardware tiene las protecciones básicas
settings-security-hardware-level-2 = Tu hardware tiene las protecciones importantes
settings-security-hardware-level-3 = Tu hardware está bien protegido
settings-security-hardware-level-4 = Tu hardware se protege a sí mismo mientras funciona
settings-security-hardware-level-5 = Tu hardware se protege a sí mismo y puede demostrarlo
settings-security-hardware-description = { $summary }, nivel { $level } de { $highest }.
settings-security-hardware-next = Para el siguiente nivel
settings-security-hardware-highest = Este es el nivel más alto que existe.
settings-security-hardware-inactive = Inactivas ahora mismo
settings-security-hardware-fix-maker = { $count ->
    [one] Solo el fabricante de tu ordenador puede añadir esta protección, normalmente con una actualización de firmware:
   *[other] Solo el fabricante de tu ordenador puede añadir estas protecciones, normalmente con una actualización de firmware:
}
settings-security-hardware-fix-firmware = { $count ->
    [one] Esta protección se puede activar en la configuración del firmware de tu ordenador:
   *[other] Estas protecciones se pueden activar en la configuración del firmware de tu ordenador:
}
settings-security-hardware-fix-system = { $count ->
    [one] Esta protección depende de cómo esté configurado el sistema:
   *[other] Estas protecciones dependen de cómo esté configurado el sistema:
}
settings-security-hardware-fix-unknown = { $count ->
    [one] Esta protección no está disponible en este ordenador:
   *[other] Estas protecciones no están disponibles en este ordenador:
}

## Device encryption

settings-encryption = Cifrado de dispositivo
settings-encryption-not-encrypted = Desactivado
settings-encryption-starts-differently = Este ordenador ahora arranca de otra forma

## Device encryption: other drives

settings-encryption-drives = Otras unidades
settings-encryption-drives-hint = Cifra otras unidades y memorias USB en Discos
settings-encryption-drive-encrypting = Cifrando una unidad, { $percent } completado
settings-encryption-drive-encrypting-paused = Cifrando una unidad, en pausa al { $percent }
settings-encryption-drive-decrypting = Descifrando una unidad, { $percent } completado
settings-encryption-drive-decrypting-paused = Descifrando una unidad, en pausa al { $percent }
settings-encryption-drives-auto-unlock = { $count ->
    [one] { $count } unidad cifrada se desbloquea con este ordenador
   *[other] { $count } unidades cifradas se desbloquean con este ordenador
}

## Passwords and keys (the keyring)

settings-passwords-title = Contraseñas y claves
settings-passwords-not-running = Tu llavero no está en marcha
settings-passwords-locked = Bloqueado
settings-passwords-contents = { $count ->
    [0] Aún no hay nada guardado
    [one] { $count } contraseña o clave
   *[other] { $count } contraseñas y claves
}
settings-passwords-protected-chip = Protegido con tu contraseña y el chip de seguridad
settings-passwords-protected = Protegido con tu contraseña
settings-passwords-unlock = Desbloquear
settings-passwords-lock = Bloquear
settings-passwords-seal-title = Sellar con el chip de seguridad
settings-passwords-seal-description = Sus copias no se podrán abrir en otro ordenador
settings-passwords-seal = Sellar
settings-passwords-fingerprint-on = Se desbloquea con tu huella
settings-passwords-fingerprint-on-description = Al iniciar sesión con ella también se desbloquean tus contraseñas
settings-passwords-fingerprint = Desbloquear con tu huella
settings-passwords-fingerprint-description = Primero añade una huella en Usuarios
settings-passwords-pin = Pedir un PIN después de la huella
settings-passwords-pin-locked = Desbloquea tu llavero para cambiar esto
settings-passwords-pin-description = Así una huella sola no puede desbloquearlas
settings-passwords-lock-with-screen = Bloquear con la pantalla
settings-passwords-apps = Inicios de sesión y actividad de aplicaciones
settings-passwords-apps-locked = Desbloquea tu llavero para verlas
settings-passwords-apps-description = Lo que las aplicaciones guardan aquí y cuándo lo usaron
settings-passwords-apps-allowed = Qué aplicaciones pueden usar tus contraseñas
settings-passwords-apps-allowed-hint = Se ajusta en Aplicaciones

## Passwords and keys: apps with access

settings-passwords-stores = Inicios de sesión de aplicaciones
settings-passwords-stores-count = { $count ->
    [one] { $count } inicio de sesión guardado
   *[other] { $count } inicios de sesión guardados
}
settings-passwords-forget = Olvidar
settings-passwords-forget-title = ¿Olvidar lo que ha guardado { $app }?
settings-passwords-forget-description = { $app } perderá los inicios de sesión que guardaba aquí, así que puede que tengas que volver a iniciar sesión en ella.

## Passwords and keys: recent access

settings-passwords-history = Accesos recientes
settings-passwords-history-read = { $app } ha usado «{ $item }»
settings-passwords-history-read-unnamed = { $app } ha usado una contraseña guardada
settings-passwords-history-saved = { $app } ha guardado «{ $item }»
settings-passwords-history-saved-unnamed = { $app } ha guardado una contraseña
settings-passwords-history-deleted = { $app } ha eliminado «{ $item }»
settings-passwords-history-deleted-unnamed = { $app } ha eliminado una contraseña guardada
settings-passwords-history-denied = { $app } no ha tenido permiso para usar «{ $item }»
settings-passwords-history-denied-unnamed = { $app } no ha tenido permiso para usar una contraseña guardada
settings-passwords-history-signed = { $app } ha firmado con «{ $item }»
settings-passwords-history-signed-unnamed = { $app } ha firmado con una contraseña guardada
settings-passwords-history-clear = Borrar el historial
settings-passwords-history-clear-button = Borrar
settings-passwords-history-clear-title = ¿Borrar los accesos recientes?
settings-passwords-history-clear-confirm = Se borrará la lista de qué aplicaciones han usado tu llavero y cuándo. Tus contraseñas y claves guardadas no cambian.

## Passwords and keys: SSH keys

settings-passwords-ssh = Claves SSH
settings-passwords-ssh-unnamed = Clave sin nombre
settings-passwords-ssh-in-chip = Guardada en el chip de seguridad
settings-passwords-ssh-added = Añadida { $when }
settings-passwords-ssh-confirm = Preguntar antes de cada uso
settings-passwords-ssh-confirm-label = Preguntar antes de cada uso de { $name }
settings-passwords-ssh-add-row = Añadir una clave
settings-passwords-ssh-remove-title = ¿Quitar «{ $name }»?
settings-passwords-ssh-remove-chip = Solo existe en el chip de seguridad de este ordenador, así que se perderá para siempre. Los servidores que solo aceptan esta clave dejarán de permitirte entrar con ella.
settings-passwords-ssh-remove-description = Los servidores que solo aceptan esta clave dejarán de permitirte entrar con ella. No se puede deshacer.
settings-passwords-ssh-add-title = Añadir una clave SSH
settings-passwords-ssh-add-description = Se crea una clave nueva en este ordenador. Copia su clave pública en los servidores en los que quieras iniciar sesión.
settings-passwords-ssh-name = Nombre
settings-passwords-ssh-name-placeholder = Por ejemplo, portátil del trabajo
settings-passwords-ssh-chip = Guardarla en el chip de seguridad
settings-passwords-ssh-chip-description = Nunca se podrá copiar fuera de este ordenador, ni siquiera por ti
settings-passwords-ssh-chip-unsupported = El chip de seguridad de este ordenador no puede guardar claves SSH
settings-passwords-ssh-add = Añadir clave
