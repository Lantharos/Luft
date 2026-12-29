## Shared buttons

settings-protection-cancel = Peruuta
settings-protection-close = Sulje
settings-protection-restart = Käynnistä uudelleen
settings-protection-remove = Poista
settings-protection-turn-on = Ota käyttöön
settings-protection-set-up = Määritä

## Privacy: screen lock

settings-privacy-screen-lock = Näytön lukitus
settings-privacy-screen-off = Näyttö sammuu
settings-privacy-screen-off-never = Ei koskaan
settings-privacy-lock-when-off = Lukitse näyttö, kun se sammuu
settings-privacy-lock-after = Lukitusviive
settings-privacy-lock-after-hint = Kuinka kauan odotetaan näytön sammumisen jälkeen
settings-privacy-lock-immediately = Heti

## Privacy: location, camera and microphone

settings-privacy-app-access = Sovellusten käyttöoikeudet
settings-privacy-location-services = Sijaintipalvelut
settings-privacy-location-services-hint = Sovellukset voivat selvittää sijaintisi karttoja, säätä ja aikavyöhykkeitä varten
settings-privacy-camera-allow = Salli sovellusten käyttää kameraa
settings-privacy-microphone-allow = Salli sovellusten käyttää mikrofonia

## Privacy: file history

settings-privacy-file-history = Tiedostohistoria
settings-privacy-remember-files = Muista viimeksi käytetyt tiedostot
settings-privacy-keep-history = Historian säilytysaika
settings-privacy-keep-forever = Aina
settings-privacy-clear-history = Tyhjennä historia
settings-privacy-clear = Tyhjennä
settings-privacy-clear-title = Tyhjennetäänkö tiedostohistoria?
settings-privacy-clear-description = Sovellukset eivät enää näytä viimeksi avaamiasi tiedostoja. Itse tiedostot pysyvät paikallaan.

## Privacy: trash and temporary files

settings-privacy-cleanup = Roskakori ja väliaikaiset tiedostot
settings-privacy-empty-trash = Tyhjennä roskakori automaattisesti
settings-privacy-delete-temp = Poista väliaikaiset tiedostot automaattisesti
settings-privacy-delete-temp-hint = Väliaikaiskansioissa olevat tiedostosi, joita mikään ei ole viime aikoina käyttänyt
settings-privacy-delete-after = Poistoviive

## Security: summary at the top of the page

settings-security-protections = Suojaukset
settings-security-protected = Laitteesi on suojattu
settings-security-could-be-safer = Laitteesi voisi olla paremmin suojattu
settings-security-not-encrypted-description = Sen levyä ei ole salattu, joten kuka tahansa sen irrottava voi lukea tiedostosi.
settings-security-firmware-ready-description = Laitteistosi laiteohjelmistopäivitykset odottavat Päivitykset-sivulla.
settings-security-encrypted-secure-boot = Levysi on salattu, ja Secure Boot valvoo sen käynnistystä.
settings-security-encrypted = Levysi on salattu.

## Security: protections

settings-security-secure-boot = Secure Boot
settings-security-secure-boot-description = Vain luotettu ohjelmisto voi käynnistää tämän tietokoneen
settings-security-chip = Suojaussiru
settings-security-chip-description = Pitää avaimet turvassa ja tarkistaa, miten tietokone käynnistyi
settings-firmware-updates-ready = Laiteohjelmistopäivityksiä on valmiina
settings-firmware-updates-count = { $count ->
    [one] { $count } laitteistopäivitys Päivitykset-sivulla
   *[other] { $count } laitteistopäivitystä Päivitykset-sivulla
}

## Security: signed startup

settings-security-signed-startup = Allekirjoitettu käynnistys
settings-security-signed-startup-on = Käynnistysvalikko ja järjestelmä on allekirjoitettu tälle tietokoneelle
settings-security-signed-startup-purpose = Sallii vain tälle tietokoneelle allekirjoitetun ohjelmiston käynnistyä
settings-security-signed-startup-restart = Otetaan käyttöön uudelleenkäynnistyksen jälkeen
settings-security-try-again = Yritä uudelleen

## Security: games with anti-cheat

settings-security-anti-cheat = Huijauksenestoa käyttävät pelit
settings-security-anti-cheat-ready = Valmis huijauksenestoa käyttäviin peleihin
settings-security-anti-cheat-removing = Poista muut avaimet sinisessä näytössä, kun käynnistät uudelleen
settings-security-anti-cheat-luft-key = Epicin on vielä lisättävä Luftin avain luetteloonsa
settings-security-anti-cheat-ready-description = Pelit voivat tarkistaa, miten tietokone käynnistyi

## Security: steps on the blue startup screen

settings-security-key-steps-remove = Poista avaimet uudelleenkäynnistyksen yhteydessä
settings-security-key-steps-remove-description = Uudelleenkäynnistyksen jälkeen sininen näyttö kysyy avainten poistamisesta. Se odottaa vain 10 sekuntia, joten paina mitä tahansa näppäintä heti, kun se tulee näkyviin.
settings-security-key-enter = Enter
settings-security-key-code = Koodi { $code }
settings-security-key-steps-remove-missed = Jos et ehdi, tietokone käynnistyy tavalliseen tapaan ja voit yrittää uudelleen täällä.
settings-security-later = Myöhemmin
settings-security-restart-now = Käynnistä uudelleen nyt

## Security: hardware security level

settings-security-hardware = Laitteistosuojaus
settings-security-hardware-level-0 = Laitteistossasi on vain vähän mahdollisista suojauksista
settings-security-hardware-level-1 = Laitteistossasi on perussuojaukset
settings-security-hardware-level-2 = Laitteistossasi on tärkeimmät suojaukset
settings-security-hardware-level-3 = Laitteistosi on hyvin suojattu
settings-security-hardware-level-4 = Laitteistosi suojaa itseään käytön aikana
settings-security-hardware-level-5 = Laitteistosi suojaa itseään ja pystyy todistamaan sen
settings-security-hardware-description = { $summary }, taso { $level }/{ $highest }.
settings-security-hardware-next = Seuraavaa tasoa varten
settings-security-hardware-highest = Tämä on korkein mahdollinen taso.
settings-security-hardware-inactive = Ei tällä hetkellä käytössä
settings-security-hardware-fix-maker = { $count ->
    [one] Vain tietokoneesi valmistaja voi lisätä tämän, yleensä laiteohjelmistopäivityksellä:
   *[other] Vain tietokoneesi valmistaja voi lisätä nämä, yleensä laiteohjelmistopäivityksellä:
}
settings-security-hardware-fix-firmware = { $count ->
    [one] Tämän voi ottaa käyttöön tietokoneen laiteohjelmiston asetuksista:
   *[other] Nämä voi ottaa käyttöön tietokoneen laiteohjelmiston asetuksista:
}
settings-security-hardware-fix-system = { $count ->
    [one] Tämä riippuu järjestelmän määrityksistä:
   *[other] Nämä riippuvat järjestelmän määrityksistä:
}
settings-security-hardware-fix-unknown = { $count ->
    [one] Tämä ei ole käytettävissä tässä tietokoneessa:
   *[other] Nämä eivät ole käytettävissä tässä tietokoneessa:
}

## Device encryption

settings-encryption = Laitteen salaus
settings-encryption-not-encrypted = Pois päältä
settings-encryption-starts-differently = Tietokone käynnistyy nyt eri tavalla

## Device encryption: other drives

settings-encryption-drives = Muut asemat
settings-encryption-drives-hint = Salaa muita asemia ja USB-tikkuja Levyt-sovelluksessa
settings-encryption-drive-encrypting = Asemaa salataan, { $percent } valmiina
settings-encryption-drive-encrypting-paused = Aseman salaus keskeytetty, { $percent } valmiina
settings-encryption-drive-decrypting = Aseman salausta puretaan, { $percent } valmiina
settings-encryption-drive-decrypting-paused = Aseman salauksen purku keskeytetty, { $percent } valmiina
settings-encryption-drives-auto-unlock = { $count ->
    [one] { $count } salattu asema avautuu tämän tietokoneen mukana
   *[other] { $count } salattua asemaa avautuu tämän tietokoneen mukana
}

## Passwords and keys (the keyring)

settings-passwords-title = Salasanat ja avaimet
settings-passwords-not-running = Avainnippu ei ole käynnissä
settings-passwords-locked = Lukittu
settings-passwords-contents = { $count ->
    [0] Ei vielä mitään tallennettuna
    [one] { $count } salasana tai avain
   *[other] { $count } salasanaa ja avainta
}
settings-passwords-protected-chip = Suojattu salasanallasi ja suojaussirulla
settings-passwords-protected = Suojattu salasanallasi
settings-passwords-unlock = Avaa lukitus
settings-passwords-lock = Lukitse
settings-passwords-seal-title = Sinetöi suojaussirulla
settings-passwords-seal-description = Niiden kopioita ei voi avata toisella tietokoneella
settings-passwords-seal = Sinetöi
settings-passwords-fingerprint-on = Lukitus avautuu sormenjäljelläsi
settings-passwords-fingerprint-on-description = Kun kirjaudut sillä, myös salasanojesi lukitus avautuu
settings-passwords-fingerprint = Avaa lukitus sormenjäljellä
settings-passwords-fingerprint-description = Lisää ensin sormenjälki Käyttäjät-sivulla
settings-passwords-pin = Kysy PIN-koodia sormenjäljen jälkeen
settings-passwords-pin-locked = Avaa avainnipun lukitus muuttaaksesi tätä
settings-passwords-pin-description = Pelkkä sormenjälki ei silloin avaa niiden lukitusta
settings-passwords-lock-with-screen = Lukitse näytön mukana
settings-passwords-apps = Sovellusten kirjautumistiedot ja toiminta
settings-passwords-apps-locked = Avaa avainnipun lukitus nähdäksesi ne
settings-passwords-apps-description = Mitä sovellukset säilyttävät täällä ja milloin ne käyttivät sitä
settings-passwords-apps-allowed = Mitkä sovellukset voivat käyttää salasanojasi
settings-passwords-apps-allowed-hint = Määritetään sivulla Sovellukset

## Passwords and keys: apps with access

settings-passwords-stores = Sovellusten kirjautumistiedot
settings-passwords-stores-count = { $count ->
    [one] { $count } tallennettu kirjautuminen
   *[other] { $count } tallennettua kirjautumista
}
settings-passwords-forget = Unohda
settings-passwords-forget-title = Unohdetaanko { $app } -sovelluksen tallentamat tiedot?
settings-passwords-forget-description = { $app } -sovellus menettää tänne tallentamansa kirjautumistiedot, joten saatat joutua kirjautumaan siihen uudelleen.

## Passwords and keys: recent access

settings-passwords-history = Viimeaikainen käyttö
settings-passwords-history-read = { $app } käytti kohdetta ”{ $item }”
settings-passwords-history-read-unnamed = { $app } käytti tallennettua salasanaa
settings-passwords-history-saved = { $app } tallensi kohteen ”{ $item }”
settings-passwords-history-saved-unnamed = { $app } tallensi salasanan
settings-passwords-history-deleted = { $app } poisti kohteen ”{ $item }”
settings-passwords-history-deleted-unnamed = { $app } poisti tallennetun salasanan
settings-passwords-history-denied = { $app } ei saanut käyttää kohdetta ”{ $item }”
settings-passwords-history-denied-unnamed = { $app } ei saanut käyttää tallennettua salasanaa
settings-passwords-history-signed = { $app } allekirjoitti kohteella ”{ $item }”
settings-passwords-history-signed-unnamed = { $app } allekirjoitti tallennetulla salasanalla
settings-passwords-history-clear = Tyhjennä historia
settings-passwords-history-clear-button = Tyhjennä
settings-passwords-history-clear-title = Tyhjennetäänkö viimeaikainen käyttö?
settings-passwords-history-clear-confirm = Luettelo siitä, mitkä sovellukset käyttivät avainnippuasi ja milloin, poistetaan. Tallennetut salasanasi ja avaimesi säilyvät ennallaan.

## Passwords and keys: SSH keys

settings-passwords-ssh = SSH-avaimet
settings-passwords-ssh-unnamed = Nimetön avain
settings-passwords-ssh-in-chip = Tallessa suojaussirussa
settings-passwords-ssh-added = Lisätty { $when }
settings-passwords-ssh-confirm = Kysy ennen jokaista käyttöä
settings-passwords-ssh-confirm-label = Kysy ennen jokaista käyttöä: { $name }
settings-passwords-ssh-add-row = Lisää avain
settings-passwords-ssh-remove-title = Poistetaanko ”{ $name }”?
settings-passwords-ssh-remove-chip = Avain on olemassa vain tämän tietokoneen suojaussirussa, joten se katoaa pysyvästi. Palvelimet, jotka hyväksyvät vain tämän avaimen, eivät enää päästä sinua sisään sillä.
settings-passwords-ssh-remove-description = Palvelimet, jotka hyväksyvät vain tämän avaimen, eivät enää päästä sinua sisään sillä. Tätä ei voi kumota.
settings-passwords-ssh-add-title = Lisää SSH-avain
settings-passwords-ssh-add-description = Tähän tietokoneeseen luodaan uusi avain. Kopioi sen julkinen avain palvelimille, joille haluat kirjautua.
settings-passwords-ssh-name = Nimi
settings-passwords-ssh-name-placeholder = Esimerkiksi työkannettava
settings-passwords-ssh-chip = Säilytä suojaussirussa
settings-passwords-ssh-chip-description = Sitä ei voi koskaan kopioida pois tästä tietokoneesta, et edes sinä itse
settings-passwords-ssh-chip-unsupported = Tämän tietokoneen suojaussiru ei voi säilyttää SSH-avaimia
settings-passwords-ssh-add = Lisää avain
