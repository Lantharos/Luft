## Shared buttons

settings-protection-cancel = Annulla
settings-protection-close = Chiudi
settings-protection-restart = Riavvia
settings-protection-remove = Rimuovi
settings-protection-turn-on = Attiva
settings-protection-set-up = Configura

## Privacy: screen lock

settings-privacy-screen-lock = Blocco schermo
settings-privacy-screen-off = Spegnimento dello schermo
settings-privacy-screen-off-never = Mai
settings-privacy-lock-when-off = Blocca lo schermo quando si spegne
settings-privacy-lock-after = Blocca dopo
settings-privacy-lock-after-hint = Quanto aspettare dopo lo spegnimento dello schermo
settings-privacy-lock-immediately = Subito

## Privacy: location, camera and microphone

settings-privacy-app-access = Accesso delle app
settings-privacy-location-services = Servizi di localizzazione
settings-privacy-location-services-hint = Consente alle app di sapere dove ti trovi, per mappe, meteo e fusi orari
settings-privacy-camera-allow = Consenti alle app di usare la fotocamera
settings-privacy-microphone-allow = Consenti alle app di usare il microfono

## Privacy: file history

settings-privacy-file-history = Cronologia dei file
settings-privacy-remember-files = Ricorda i file usati di recente
settings-privacy-keep-history = Conserva la cronologia per
settings-privacy-keep-forever = Sempre
settings-privacy-clear-history = Cancella la cronologia
settings-privacy-clear = Cancella
settings-privacy-clear-title = Cancellare la cronologia dei file?
settings-privacy-clear-description = Le app non mostreranno più i file che hai aperto di recente. I file restano dove sono.

## Privacy: trash and temporary files

settings-privacy-cleanup = Cestino e file temporanei
settings-privacy-empty-trash = Svuota automaticamente il Cestino
settings-privacy-delete-temp = Elimina automaticamente i file temporanei
settings-privacy-delete-temp-hint = I tuoi file nelle cartelle temporanee che nessuno ha usato di recente
settings-privacy-delete-after = Elimina dopo

## Security: summary at the top of the page

settings-security-protections = Protezioni
settings-security-protected = Il dispositivo è protetto
settings-security-could-be-safer = Il dispositivo potrebbe essere più sicuro
settings-security-not-encrypted-description = Il suo disco non è crittografato, quindi chiunque lo estragga può leggerne i file.
settings-security-firmware-ready-description = Gli aggiornamenti del firmware per il tuo hardware sono pronti in Aggiornamenti.
settings-security-encrypted-secure-boot = Il disco è crittografato e Secure Boot controlla come si avvia.
settings-security-encrypted = Il disco è crittografato.

## Security: protections

settings-security-secure-boot = Secure Boot
settings-security-secure-boot-description = Solo software attendibile può avviare questo computer
settings-security-chip = Chip di sicurezza
settings-security-chip-description = Protegge le chiavi e controlla come si è avviato questo computer
settings-firmware-updates-ready = Gli aggiornamenti del firmware sono pronti
settings-firmware-updates-count = { $count ->
    [one] { $count } aggiornamento per il tuo hardware in Aggiornamenti
   *[other] { $count } aggiornamenti per il tuo hardware in Aggiornamenti
}

## Security: signed startup

settings-security-signed-startup = Avvio firmato
settings-security-signed-startup-on = Il menu di avvio e il sistema sono firmati per questo computer
settings-security-signed-startup-purpose = Consente di avviare questo computer solo con software firmato appositamente
settings-security-signed-startup-restart = Entra in uso dopo il riavvio
settings-security-try-again = Riprova

## Security: games with anti-cheat

settings-security-anti-cheat = Giochi con anti-cheat
settings-security-anti-cheat-ready = Pronto per i giochi con anti-cheat
settings-security-anti-cheat-removing = Rimuovi le altre chiavi nella schermata blu al riavvio
settings-security-anti-cheat-luft-key = Epic deve ancora aggiungere la chiave di Luft al suo elenco
settings-security-anti-cheat-ready-description = I giochi possono controllare come si è avviato questo computer

## Security: steps on the blue startup screen

settings-security-key-steps-remove = Rimuovi le chiavi al riavvio
settings-security-key-steps-remove-description = Dopo il riavvio, una schermata blu chiede se rimuovere le chiavi. Aspetta solo 10 secondi, quindi premi un tasto qualsiasi appena compare.
settings-security-key-enter = Invio
settings-security-key-code = Codice { $code }
settings-security-key-steps-remove-missed = Se non fai in tempo, il computer si avvia come al solito e puoi riprovare da qui.
settings-security-later = Più tardi
settings-security-restart-now = Riavvia ora

## Security: hardware security level

settings-security-hardware = Sicurezza dell’hardware
settings-security-hardware-level-0 = Il tuo hardware ha poche delle protezioni che potrebbe avere
settings-security-hardware-level-1 = Il tuo hardware ha le protezioni di base
settings-security-hardware-level-2 = Il tuo hardware ha le protezioni importanti
settings-security-hardware-level-3 = Il tuo hardware è ben protetto
settings-security-hardware-level-4 = Il tuo hardware si protegge mentre è in funzione
settings-security-hardware-level-5 = Il tuo hardware si protegge e può dimostrarlo
settings-security-hardware-description = { $summary }, livello { $level } di { $highest }.
settings-security-hardware-next = Per il livello successivo
settings-security-hardware-highest = Questo è il livello più alto che esista.
settings-security-hardware-inactive = Non attive al momento
settings-security-hardware-fix-maker = { $count ->
    [one] Solo il produttore del computer può aggiungere questa protezione, di solito con un aggiornamento del firmware:
   *[other] Solo il produttore del computer può aggiungere queste protezioni, di solito con un aggiornamento del firmware:
}
settings-security-hardware-fix-firmware = { $count ->
    [one] Questa protezione si può attivare nelle impostazioni del firmware del computer:
   *[other] Queste protezioni si possono attivare nelle impostazioni del firmware del computer:
}
settings-security-hardware-fix-system = { $count ->
    [one] Questa protezione dipende da come è configurato il sistema:
   *[other] Queste protezioni dipendono da come è configurato il sistema:
}
settings-security-hardware-fix-unknown = { $count ->
    [one] Questa protezione non è disponibile su questo computer:
   *[other] Queste protezioni non sono disponibili su questo computer:
}

## Device encryption

settings-encryption = Crittografia del dispositivo
settings-encryption-not-encrypted = Disattivata
settings-encryption-starts-differently = Questo computer ora si avvia in modo diverso

## Device encryption: other drives

settings-encryption-drives = Altre unità
settings-encryption-drives-hint = Crittografa altre unità e chiavette USB in Dischi
settings-encryption-drive-encrypting = Crittografia di un’unità, { $percent } completato
settings-encryption-drive-encrypting-paused = Crittografia di un’unità, in pausa al { $percent }
settings-encryption-drive-decrypting = Decrittografia di un’unità, { $percent } completato
settings-encryption-drive-decrypting-paused = Decrittografia di un’unità, in pausa al { $percent }
settings-encryption-drives-auto-unlock = { $count ->
    [one] { $count } unità crittografata si sblocca con questo computer
   *[other] { $count } unità crittografate si sbloccano con questo computer
}

## Passwords and keys (the keyring)

settings-passwords-title = Password e chiavi
settings-passwords-not-running = Il Portachiavi non è in esecuzione
settings-passwords-locked = Bloccato
settings-passwords-contents = { $count ->
    [0] Ancora niente di salvato
    [one] { $count } password o chiave
   *[other] { $count } password e chiavi
}
settings-passwords-protected-chip = Protetto dalla tua password e dal chip di sicurezza
settings-passwords-protected = Protetto dalla tua password
settings-passwords-unlock = Sblocca
settings-passwords-lock = Blocca
settings-passwords-seal-title = Sigilla con il chip di sicurezza
settings-passwords-seal-description = Le loro copie non si possono aprire su un altro computer
settings-passwords-seal = Sigilla
settings-passwords-fingerprint-on = Si sblocca con l’impronta digitale
settings-passwords-fingerprint-on-description = Accedere con l’impronta sblocca anche le tue password
settings-passwords-fingerprint = Sblocca con l’impronta digitale
settings-passwords-fingerprint-description = Prima aggiungi un’impronta in Utenti
settings-passwords-pin = Chiedi un PIN dopo l’impronta
settings-passwords-pin-locked = Sblocca il Portachiavi per cambiare questa opzione
settings-passwords-pin-description = Così l’impronta da sola non basta a sbloccarle
settings-passwords-lock-with-screen = Blocca insieme allo schermo
settings-passwords-apps = Credenziali e attività delle app
settings-passwords-apps-locked = Sblocca il Portachiavi per vederle
settings-passwords-apps-description = Cosa conservano qui le app e quando l’hanno usato
settings-passwords-apps-allowed = Quali app possono usare le tue password
settings-passwords-apps-allowed-hint = Si imposta in App

## Passwords and keys: apps with access

settings-passwords-stores = Credenziali delle app
settings-passwords-stores-count = { $count ->
    [one] { $count } credenziale salvata
   *[other] { $count } credenziali salvate
}
settings-passwords-forget = Dimentica
settings-passwords-forget-title = Dimenticare ciò che { $app } ha salvato?
settings-passwords-forget-description = { $app } perde le credenziali che conservava qui, quindi potresti dover accedere di nuovo.

## Passwords and keys: recent access

settings-passwords-history = Accessi recenti
settings-passwords-history-read = { $app } ha usato “{ $item }”
settings-passwords-history-read-unnamed = { $app } ha usato una password salvata
settings-passwords-history-saved = { $app } ha salvato “{ $item }”
settings-passwords-history-saved-unnamed = { $app } ha salvato una password
settings-passwords-history-deleted = { $app } ha eliminato “{ $item }”
settings-passwords-history-deleted-unnamed = { $app } ha eliminato una password salvata
settings-passwords-history-denied = { $app } non ha avuto il permesso di usare “{ $item }”
settings-passwords-history-denied-unnamed = { $app } non ha avuto il permesso di usare una password salvata
settings-passwords-history-signed = { $app } ha firmato con “{ $item }”
settings-passwords-history-signed-unnamed = { $app } ha firmato con una password salvata
settings-passwords-history-clear = Cancella la cronologia
settings-passwords-history-clear-button = Cancella
settings-passwords-history-clear-title = Cancellare gli accessi recenti?
settings-passwords-history-clear-confirm = L’elenco delle app che hanno usato il Portachiavi, e di quando, viene cancellato. Le password e le chiavi salvate restano come sono.

## Passwords and keys: SSH keys

settings-passwords-ssh = Chiavi SSH
settings-passwords-ssh-unnamed = Chiave senza nome
settings-passwords-ssh-in-chip = Conservata nel chip di sicurezza
settings-passwords-ssh-added = Aggiunta { $when }
settings-passwords-ssh-confirm = Chiedi prima di ogni uso
settings-passwords-ssh-confirm-label = Chiedi prima di ogni uso di { $name }
settings-passwords-ssh-add-row = Aggiungi una chiave
settings-passwords-ssh-remove-title = Rimuovere “{ $name }”?
settings-passwords-ssh-remove-chip = Esiste solo nel chip di sicurezza di questo computer, quindi sparisce per sempre. I server che accettano solo questa chiave non ti faranno più entrare con essa.
settings-passwords-ssh-remove-description = I server che accettano solo questa chiave non ti faranno più entrare con essa. L’operazione non si può annullare.
settings-passwords-ssh-add-title = Aggiungi una chiave SSH
settings-passwords-ssh-add-description = Viene creata una nuova chiave su questo computer. Copia la sua chiave pubblica sui server a cui vuoi accedere.
settings-passwords-ssh-name = Nome
settings-passwords-ssh-name-placeholder = Per esempio, portatile di lavoro
settings-passwords-ssh-chip = Conservala nel chip di sicurezza
settings-passwords-ssh-chip-description = Non potrà mai essere copiata fuori da questo computer, nemmeno da te
settings-passwords-ssh-chip-unsupported = Il chip di sicurezza di questo computer non può contenere chiavi SSH
settings-passwords-ssh-add = Aggiungi chiave
