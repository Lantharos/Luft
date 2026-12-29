## Shared buttons

settings-protection-cancel = Annuler
settings-protection-close = Fermer
settings-protection-restart = Redémarrer
settings-protection-remove = Supprimer
settings-protection-turn-on = Activer
settings-protection-set-up = Configurer

## Privacy: screen lock

settings-privacy-screen-lock = Verrouillage de l’écran
settings-privacy-screen-off = Extinction de l’écran
settings-privacy-screen-off-never = Jamais
settings-privacy-lock-when-off = Verrouiller l’écran quand il s’éteint
settings-privacy-lock-after = Verrouiller après
settings-privacy-lock-after-hint = Délai après l’extinction de l’écran
settings-privacy-lock-immediately = Immédiatement

## Privacy: location, camera and microphone

settings-privacy-app-access = Accès des applications
settings-privacy-location-services = Services de localisation
settings-privacy-location-services-hint = Permet aux applications de savoir où vous êtes, pour les cartes, la météo et les fuseaux horaires
settings-privacy-camera-allow = Autoriser les applications à utiliser la caméra
settings-privacy-microphone-allow = Autoriser les applications à utiliser le microphone

## Privacy: file history

settings-privacy-file-history = Historique des fichiers
settings-privacy-remember-files = Mémoriser les fichiers récents
settings-privacy-keep-history = Conserver l’historique
settings-privacy-keep-forever = Toujours
settings-privacy-clear-history = Effacer l’historique
settings-privacy-clear = Effacer
settings-privacy-clear-title = Effacer l’historique des fichiers ?
settings-privacy-clear-description = Les applications n’afficheront plus les fichiers ouverts récemment. Les fichiers eux-mêmes restent où ils sont.

## Privacy: trash and temporary files

settings-privacy-cleanup = Corbeille et fichiers temporaires
settings-privacy-empty-trash = Vider la Corbeille automatiquement
settings-privacy-delete-temp = Supprimer automatiquement les fichiers temporaires
settings-privacy-delete-temp-hint = Vos fichiers des dossiers temporaires qui n’ont pas servi récemment
settings-privacy-delete-after = Supprimer après

## Security: summary at the top of the page

settings-security-protections = Protections
settings-security-protected = Votre appareil est protégé
settings-security-could-be-safer = Votre appareil pourrait être mieux protégé
settings-security-not-encrypted-description = Son disque n’est pas chiffré, donc quiconque le retire peut lire vos fichiers.
settings-security-firmware-ready-description = Des mises à jour du micrologiciel de votre matériel sont prêtes dans Mises à jour.
settings-security-encrypted-secure-boot = Votre disque est chiffré et Secure Boot vérifie son démarrage.
settings-security-encrypted = Votre disque est chiffré.

## Security: protections

settings-security-secure-boot = Secure Boot
settings-security-secure-boot-description = Seuls des logiciels de confiance peuvent démarrer cet ordinateur
settings-security-chip = Puce de sécurité
settings-security-chip-description = Protège les clés et vérifie comment cet ordinateur a démarré
settings-firmware-updates-ready = Des mises à jour du micrologiciel sont prêtes
settings-firmware-updates-count = { $count ->
    [one] { $count } mise à jour de votre matériel dans Mises à jour
   *[other] { $count } mises à jour de votre matériel dans Mises à jour
}

## Security: signed startup

settings-security-signed-startup = Démarrage signé
settings-security-signed-startup-on = Le menu de démarrage et le système sont signés pour cet ordinateur
settings-security-signed-startup-purpose = Seuls les logiciels signés pour cet ordinateur peuvent le démarrer
settings-security-signed-startup-restart = Pris en compte après le redémarrage
settings-security-try-again = Réessayer

## Security: games with anti-cheat

settings-security-anti-cheat = Jeux avec anti-triche
settings-security-anti-cheat-ready = Prêt pour les jeux avec anti-triche
settings-security-anti-cheat-removing = Supprimez les autres clés sur l’écran bleu au redémarrage
settings-security-anti-cheat-luft-key = Epic doit encore ajouter la clé de Luft à sa liste
settings-security-anti-cheat-ready-description = Les jeux peuvent vérifier comment cet ordinateur a démarré

## Security: steps on the blue startup screen

settings-security-key-steps-remove = Supprimer les clés au redémarrage
settings-security-key-steps-remove-description = Après le redémarrage, un écran bleu propose de supprimer des clés. Il n’attend que 10 secondes : appuyez sur une touche dès qu’il apparaît.
settings-security-key-enter = Entrée
settings-security-key-code = Code { $code }
settings-security-key-steps-remove-missed = Si vous le manquez, l’ordinateur démarre normalement et vous pourrez réessayer ici.
settings-security-later = Plus tard
settings-security-restart-now = Redémarrer maintenant

## Security: hardware security level

settings-security-hardware = Sécurité matérielle
settings-security-hardware-level-0 = Votre matériel dispose de peu des protections possibles
settings-security-hardware-level-1 = Votre matériel dispose des protections de base
settings-security-hardware-level-2 = Votre matériel dispose des protections importantes
settings-security-hardware-level-3 = Votre matériel est bien protégé
settings-security-hardware-level-4 = Votre matériel se protège pendant son fonctionnement
settings-security-hardware-level-5 = Votre matériel se protège et peut le prouver
settings-security-hardware-description = { $summary }, niveau { $level } sur { $highest }.
settings-security-hardware-next = Pour le niveau suivant
settings-security-hardware-highest = C’est le niveau le plus élevé.
settings-security-hardware-inactive = Inactives pour le moment
settings-security-hardware-fix-maker = { $count ->
    [one] Seul le fabricant de votre ordinateur peut ajouter cette protection, généralement par une mise à jour du micrologiciel :
   *[other] Seul le fabricant de votre ordinateur peut ajouter ces protections, généralement par une mise à jour du micrologiciel :
}
settings-security-hardware-fix-firmware = { $count ->
    [one] Cette protection peut être activée dans les paramètres du micrologiciel de votre ordinateur :
   *[other] Ces protections peuvent être activées dans les paramètres du micrologiciel de votre ordinateur :
}
settings-security-hardware-fix-system = { $count ->
    [one] Cette protection dépend de la configuration du système :
   *[other] Ces protections dépendent de la configuration du système :
}
settings-security-hardware-fix-unknown = { $count ->
    [one] Cette protection n’est pas disponible sur cet ordinateur :
   *[other] Ces protections ne sont pas disponibles sur cet ordinateur :
}

## Device encryption

settings-encryption = Chiffrement de l’appareil
settings-encryption-not-encrypted = Désactivé
settings-encryption-starts-differently = Cet ordinateur démarre différemment

## Device encryption: other drives

settings-encryption-drives = Autres lecteurs
settings-encryption-drives-hint = Chiffrez d’autres lecteurs et clés USB dans Disques
settings-encryption-drive-encrypting = Chiffrement d’un lecteur, terminé à { $percent }
settings-encryption-drive-encrypting-paused = Chiffrement d’un lecteur, en pause à { $percent }
settings-encryption-drive-decrypting = Déchiffrement d’un lecteur, terminé à { $percent }
settings-encryption-drive-decrypting-paused = Déchiffrement d’un lecteur, en pause à { $percent }
settings-encryption-drives-auto-unlock = { $count ->
    [one] { $count } lecteur chiffré se déverrouille avec cet ordinateur
   *[other] { $count } lecteurs chiffrés se déverrouillent avec cet ordinateur
}

## Passwords and keys (the keyring)

settings-passwords-title = Mots de passe et clés
settings-passwords-not-running = Votre trousseau n’est pas lancé
settings-passwords-locked = Verrouillé
settings-passwords-contents = { $count ->
    [0] Rien d’enregistré pour l’instant
    [one] { $count } mot de passe ou clé
   *[other] { $count } mots de passe et clés
}
settings-passwords-protected-chip = Protégé par votre mot de passe et la puce de sécurité
settings-passwords-protected = Protégé par votre mot de passe
settings-passwords-unlock = Déverrouiller
settings-passwords-lock = Verrouiller
settings-passwords-seal-title = Sceller avec la puce de sécurité
settings-passwords-seal-description = Leurs copies ne peuvent pas être ouvertes sur un autre ordinateur
settings-passwords-seal = Sceller
settings-passwords-fingerprint-on = Se déverrouille avec votre empreinte digitale
settings-passwords-fingerprint-on-description = La connexion par empreinte déverrouille aussi vos mots de passe
settings-passwords-fingerprint = Déverrouiller avec votre empreinte digitale
settings-passwords-fingerprint-description = Ajoutez d’abord une empreinte dans Utilisateurs
settings-passwords-pin = Demander un code PIN après l’empreinte
settings-passwords-pin-locked = Déverrouillez votre trousseau pour modifier ce paramètre
settings-passwords-pin-description = Pour qu’une empreinte seule ne suffise pas à les déverrouiller
settings-passwords-lock-with-screen = Verrouiller avec l’écran
settings-passwords-apps = Identifiants et activité des applications
settings-passwords-apps-locked = Déverrouillez votre trousseau pour les afficher
settings-passwords-apps-description = Ce que les applications conservent ici et quand elles l’ont utilisé
settings-passwords-apps-allowed = Applications autorisées à utiliser vos mots de passe
settings-passwords-apps-allowed-hint = À régler dans Applications

## Passwords and keys: apps with access

settings-passwords-stores = Identifiants des applications
settings-passwords-stores-count = { $count ->
    [one] { $count } identifiant enregistré
   *[other] { $count } identifiants enregistrés
}
settings-passwords-forget = Oublier
settings-passwords-forget-title = Oublier les données enregistrées par { $app } ?
settings-passwords-forget-description = { $app } perdra les identifiants conservés ici ; vous devrez peut-être vous y reconnecter.

## Passwords and keys: recent access

settings-passwords-history = Accès récents
settings-passwords-history-read = { $app } a utilisé « { $item } »
settings-passwords-history-read-unnamed = { $app } a utilisé un mot de passe enregistré
settings-passwords-history-saved = { $app } a enregistré « { $item } »
settings-passwords-history-saved-unnamed = { $app } a enregistré un mot de passe
settings-passwords-history-deleted = { $app } a supprimé « { $item } »
settings-passwords-history-deleted-unnamed = { $app } a supprimé un mot de passe enregistré
settings-passwords-history-denied = Accès à « { $item } » refusé pour { $app }
settings-passwords-history-denied-unnamed = Accès à un mot de passe enregistré refusé pour { $app }
settings-passwords-history-signed = { $app } a signé avec « { $item } »
settings-passwords-history-signed-unnamed = { $app } a signé avec un mot de passe enregistré
settings-passwords-history-clear = Effacer l’historique
settings-passwords-history-clear-button = Effacer
settings-passwords-history-clear-title = Effacer les accès récents ?
settings-passwords-history-clear-confirm = La liste des applications ayant utilisé votre trousseau, avec les dates, sera effacée. Vos mots de passe et clés enregistrés ne changent pas.

## Passwords and keys: SSH keys

settings-passwords-ssh = Clés SSH
settings-passwords-ssh-unnamed = Clé sans nom
settings-passwords-ssh-in-chip = Conservée dans la puce de sécurité
settings-passwords-ssh-added = Ajoutée { $when }
settings-passwords-ssh-confirm = Demander avant chaque utilisation
settings-passwords-ssh-confirm-label = Demander avant chaque utilisation de { $name }
settings-passwords-ssh-add-row = Ajouter une clé
settings-passwords-ssh-remove-title = Supprimer « { $name } » ?
settings-passwords-ssh-remove-chip = Elle n’existe que dans la puce de sécurité de cet ordinateur et sera donc perdue définitivement. Les serveurs qui n’acceptent que cette clé ne vous laisseront plus vous connecter avec.
settings-passwords-ssh-remove-description = Les serveurs qui n’acceptent que cette clé ne vous laisseront plus vous connecter avec. Cette action est irréversible.
settings-passwords-ssh-add-title = Ajouter une clé SSH
settings-passwords-ssh-add-description = Une nouvelle clé est créée sur cet ordinateur. Copiez sa clé publique sur les serveurs auxquels vous voulez vous connecter.
settings-passwords-ssh-name = Nom
settings-passwords-ssh-name-placeholder = Par exemple, portable du travail
settings-passwords-ssh-chip = La conserver dans la puce de sécurité
settings-passwords-ssh-chip-description = Elle ne pourra jamais être copiée hors de cet ordinateur, pas même par vous
settings-passwords-ssh-chip-unsupported = La puce de sécurité de cet ordinateur ne peut pas contenir de clés SSH
settings-passwords-ssh-add = Ajouter la clé
