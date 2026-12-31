## Shared buttons

settings-protection-cancel = Zrušit
settings-protection-close = Zavřít
settings-protection-restart = Restartovat
settings-protection-remove = Odebrat
settings-protection-turn-on = Zapnout
settings-protection-set-up = Nastavit

## Privacy: screen lock

settings-privacy-screen-lock = Zámek obrazovky
settings-privacy-screen-off = Vypnutí obrazovky
settings-privacy-screen-off-never = Nikdy
settings-privacy-lock-when-off = Zamknout obrazovku, když se vypne
settings-privacy-lock-after = Prodleva zamknutí
settings-privacy-lock-after-hint = Jak dlouho čekat po vypnutí obrazovky
settings-privacy-lock-immediately = Okamžitě

## Privacy: location, camera and microphone

settings-privacy-app-access = Přístup aplikací
settings-privacy-location-services = Služby určování polohy
settings-privacy-location-services-hint = Aplikace můžou zjistit, kde jste, kvůli mapám, počasí a časovým pásmům
settings-privacy-camera-allow = Povolit aplikacím používat kameru
settings-privacy-microphone-allow = Povolit aplikacím používat mikrofon

## Privacy: file history

settings-privacy-file-history = Historie souborů
settings-privacy-remember-files = Pamatovat si nedávno použité soubory
settings-privacy-keep-history = Doba uchování historie
settings-privacy-keep-forever = Navždy
settings-privacy-clear-history = Vymazat historii
settings-privacy-clear = Vymazat
settings-privacy-clear-title = Vymazat historii souborů?
settings-privacy-clear-description = Aplikace už nebudou zobrazovat soubory, které jste nedávno otevřeli. Samotné soubory zůstanou, kde jsou.

## Privacy: trash and temporary files

settings-privacy-cleanup = Koš a dočasné soubory
settings-privacy-empty-trash = Automaticky vysypat koš
settings-privacy-delete-temp = Automaticky odstraňovat dočasné soubory
settings-privacy-delete-temp-hint = Vaše soubory v dočasných složkách, které v poslední době nic nepoužilo
settings-privacy-delete-after = Odstraňovat starší než

## Security: summary at the top of the page

settings-security-protections = Ochrany
settings-security-protected = Vaše zařízení je chráněné
settings-security-could-be-safer = Vaše zařízení by mohlo být lépe chráněné
settings-security-not-encrypted-description = Jeho disk není šifrovaný, takže kdokoli, kdo ho vyjme, si může přečíst vaše soubory.
settings-security-firmware-ready-description = Aktualizace firmwaru pro váš hardware jsou připravené na stránce Aktualizace.
settings-security-encrypted-secure-boot = Disk je šifrovaný a Secure Boot kontroluje, jak se počítač spouští.
settings-security-encrypted = Disk je šifrovaný.

## Security: protections

settings-security-secure-boot = Secure Boot
settings-security-secure-boot-description = Tento počítač může spustit jen důvěryhodný software
settings-security-chip = Bezpečnostní čip
settings-security-chip-description = Chrání klíče a kontroluje, jak se tento počítač spustil
settings-firmware-updates-ready = Aktualizace firmwaru jsou připravené
settings-firmware-updates-count = { $count ->
    [one] { $count } aktualizace pro váš hardware na stránce Aktualizace
    [few] { $count } aktualizace pro váš hardware na stránce Aktualizace
    [many] { $count } aktualizace pro váš hardware na stránce Aktualizace
   *[other] { $count } aktualizací pro váš hardware na stránce Aktualizace
}

## Security: signed startup

settings-security-signed-startup = Podepsané spouštění
settings-security-signed-startup-on = Spouštěcí nabídka a systém jsou podepsané pro tento počítač
settings-security-signed-startup-purpose = Počítač spustí jen software podepsaný pro tento počítač
settings-security-signed-startup-restart = Začne se používat po restartu
settings-security-try-again = Zkusit znovu

## Security: games with anti-cheat

settings-security-anti-cheat = Hry s ochranou proti podvádění
settings-security-anti-cheat-ready = Připraveno pro hry s ochranou proti podvádění
settings-security-anti-cheat-removing = Při restartu odeberte ostatní klíče na modré obrazovce
settings-security-anti-cheat-luft-key = Epic ještě musí přidat klíč Luftu na svůj seznam
settings-security-anti-cheat-ready-description = Hry můžou ověřit, jak se tento počítač spustil

## Security: steps on the blue startup screen

settings-security-key-steps-remove = Odebrání klíčů při restartu
settings-security-key-steps-remove-description = Po restartu se modrá obrazovka zeptá na odebrání klíčů. Čeká jen 10 sekund, proto hned, jak se objeví, stiskněte libovolnou klávesu.
settings-security-key-enter = Enter
settings-security-key-code = Kód { $code }
settings-security-key-steps-remove-missed = Pokud to nestihnete, počítač se spustí jako obvykle a můžete to zkusit znovu tady.
settings-security-later = Později
settings-security-restart-now = Restartovat

## Security: hardware security level

settings-security-hardware = Zabezpečení hardwaru
settings-security-hardware-level-0 = Váš hardware má jen málo ochran, které by mohl mít
settings-security-hardware-level-1 = Váš hardware má základní ochrany
settings-security-hardware-level-2 = Váš hardware má důležité ochrany
settings-security-hardware-level-3 = Váš hardware je dobře chráněný
settings-security-hardware-level-4 = Váš hardware se chrání i za běhu
settings-security-hardware-level-5 = Váš hardware se chrání i za běhu a umí to prokázat
settings-security-hardware-description = { $summary }, úroveň { $level } z { $highest }.
settings-security-hardware-next = Pro další úroveň
settings-security-hardware-highest = Toto je nejvyšší možná úroveň.
settings-security-hardware-inactive = Momentálně neaktivní
settings-security-hardware-fix-maker = { $count ->
    [one] Tuto ochranu může přidat jen výrobce počítače, obvykle aktualizací firmwaru:
    [few] Tyto ochrany může přidat jen výrobce počítače, obvykle aktualizací firmwaru:
    [many] Tyto ochrany může přidat jen výrobce počítače, obvykle aktualizací firmwaru:
   *[other] Tyto ochrany může přidat jen výrobce počítače, obvykle aktualizací firmwaru:
}
settings-security-hardware-fix-firmware = { $count ->
    [one] Tuto ochranu lze zapnout v nastavení firmwaru počítače:
    [few] Tyto ochrany lze zapnout v nastavení firmwaru počítače:
    [many] Tyto ochrany lze zapnout v nastavení firmwaru počítače:
   *[other] Tyto ochrany lze zapnout v nastavení firmwaru počítače:
}
settings-security-hardware-fix-system = { $count ->
    [one] Tato ochrana závisí na nastavení systému:
    [few] Tyto ochrany závisí na nastavení systému:
    [many] Tyto ochrany závisí na nastavení systému:
   *[other] Tyto ochrany závisí na nastavení systému:
}
settings-security-hardware-fix-unknown = { $count ->
    [one] Tato ochrana není v tomto počítači k dispozici:
    [few] Tyto ochrany nejsou v tomto počítači k dispozici:
    [many] Tyto ochrany nejsou v tomto počítači k dispozici:
   *[other] Tyto ochrany nejsou v tomto počítači k dispozici:
}

## Device encryption

settings-encryption = Šifrování zařízení
settings-encryption-not-encrypted = Vypnuto
settings-encryption-starts-differently = Tento počítač se teď spouští jinak

## Device encryption: other drives

settings-encryption-drives = Další jednotky
settings-encryption-drives-hint = Další jednotky a flash disky zašifrujete v aplikaci Disky
settings-encryption-drive-encrypting = Šifrování jednotky, hotovo { $percent }
settings-encryption-drive-encrypting-paused = Šifrování jednotky, pozastaveno na { $percent }
settings-encryption-drive-decrypting = Dešifrování jednotky, hotovo { $percent }
settings-encryption-drive-decrypting-paused = Dešifrování jednotky, pozastaveno na { $percent }
settings-encryption-drives-auto-unlock = { $count ->
    [one] { $count } šifrovaná jednotka se odemyká spolu s tímto počítačem
    [few] { $count } šifrované jednotky se odemykají spolu s tímto počítačem
    [many] { $count } šifrované jednotky se odemyká spolu s tímto počítačem
   *[other] { $count } šifrovaných jednotek se odemyká spolu s tímto počítačem
}

## Passwords and keys (the keyring)

settings-passwords-title = Hesla a klíče
settings-passwords-not-running = Klíčenka není spuštěná
settings-passwords-locked = Zamčeno
settings-passwords-contents = { $count ->
    [0] Zatím nic uloženo
    [one] { $count } heslo nebo klíč
    [few] { $count } hesla nebo klíče
    [many] { $count } hesla nebo klíče
   *[other] { $count } hesel a klíčů
}
settings-passwords-protected-chip = Chráněno vaším heslem a bezpečnostním čipem
settings-passwords-protected = Chráněno vaším heslem
settings-passwords-unlock = Odemknout
settings-passwords-lock = Zamknout
settings-passwords-seal-title = Zapečetit bezpečnostním čipem
settings-passwords-seal-description = Jejich kopie nepůjde otevřít v jiném počítači
settings-passwords-seal = Zapečetit
settings-passwords-fingerprint-on = Odemyká se otiskem prstu
settings-passwords-fingerprint-on-description = Přihlášením otiskem prstu se odemknou i hesla
settings-passwords-fingerprint = Odemykat otiskem prstu
settings-passwords-fingerprint-description = Nejdřív přidejte otisk prstu na stránce Uživatelé
settings-passwords-pin = Po otisku prstu žádat PIN
settings-passwords-pin-locked = Chcete-li to změnit, odemkněte klíčenku
settings-passwords-pin-description = Aby je nemohl odemknout jen otisk prstu
settings-passwords-lock-with-screen = Zamykat spolu s obrazovkou
settings-passwords-apps = Přihlášení a aktivita aplikací
settings-passwords-apps-locked = Chcete-li je zobrazit, odemkněte klíčenku
settings-passwords-apps-description = Co si zde aplikace ukládají a kdy to použily
settings-passwords-apps-allowed = Které aplikace mohou používat vaše hesla
settings-passwords-apps-allowed-hint = Nastavuje se na stránce Aplikace

## Passwords and keys: apps with access

settings-passwords-stores = Přihlášení aplikací
settings-passwords-stores-count = { $count ->
    [one] { $count } uložené přihlášení
    [few] { $count } uložená přihlášení
    [many] { $count } uloženého přihlášení
   *[other] { $count } uložených přihlášení
}
settings-passwords-forget = Zapomenout
settings-passwords-forget-title = Zapomenout, co uložila aplikace { $app }?
settings-passwords-forget-description = Aplikace { $app } přijde o přihlášení, která si tu uložila, takže se v ní možná budete muset znovu přihlásit.

## Passwords and keys: recent access

settings-passwords-history = Nedávný přístup
settings-passwords-history-read = Aplikace { $app } použila „{ $item }“
settings-passwords-history-read-unnamed = Aplikace { $app } použila uložené heslo
settings-passwords-history-saved = Aplikace { $app } uložila „{ $item }“
settings-passwords-history-saved-unnamed = Aplikace { $app } uložila heslo
settings-passwords-history-deleted = Aplikace { $app } odstranila „{ $item }“
settings-passwords-history-deleted-unnamed = Aplikace { $app } odstranila uložené heslo
settings-passwords-history-denied = Aplikace { $app } nesměla použít „{ $item }“
settings-passwords-history-denied-unnamed = Aplikace { $app } nesměla použít uložené heslo
settings-passwords-history-signed = Aplikace { $app } podepsala pomocí „{ $item }“
settings-passwords-history-signed-unnamed = Aplikace { $app } podepsala pomocí uloženého hesla
settings-passwords-history-clear = Vymazat historii
settings-passwords-history-clear-button = Vymazat
settings-passwords-history-clear-title = Vymazat nedávný přístup?
settings-passwords-history-clear-confirm = Seznam aplikací, které použily klíčenku, a časů použití se vymaže. Uložená hesla a klíče zůstanou beze změny.

## Passwords and keys: SSH keys

settings-passwords-ssh = Klíče SSH
settings-passwords-ssh-unnamed = Klíč bez názvu
settings-passwords-ssh-in-chip = Uložen v bezpečnostním čipu
settings-passwords-ssh-added = Přidáno { $when }
settings-passwords-ssh-confirm = Ptát se před každým použitím
settings-passwords-ssh-confirm-label = Ptát se před každým použitím klíče { $name }
settings-passwords-ssh-add-row = Přidat klíč
settings-passwords-ssh-remove-title = Odebrat „{ $name }“?
settings-passwords-ssh-remove-chip = Existuje jen v bezpečnostním čipu tohoto počítače, takže zmizí natrvalo. Servery, které přijímají jen tento klíč, vás s ním už nepustí.
settings-passwords-ssh-remove-description = Servery, které přijímají jen tento klíč, vás s ním už nepustí. Tuto akci nelze vrátit zpět.
settings-passwords-ssh-add-title = Přidat klíč SSH
settings-passwords-ssh-add-description = V tomto počítači se vytvoří nový klíč. Jeho veřejný klíč zkopírujte na servery, ke kterým se chcete přihlašovat.
settings-passwords-ssh-name = Název
settings-passwords-ssh-name-placeholder = Například pracovní notebook
settings-passwords-ssh-chip = Uložit v bezpečnostním čipu
settings-passwords-ssh-chip-description = Nikdy ho nepůjde z tohoto počítače zkopírovat, ani vámi
settings-passwords-ssh-chip-unsupported = Bezpečnostní čip tohoto počítače neumí uchovávat klíče SSH
settings-passwords-ssh-add = Přidat klíč
