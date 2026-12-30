## Window title bar buttons (screen-reader labels)

ui-window-minimize = Minimizar
ui-window-maximize = Maximizar
ui-window-close = Fechar

## Text editing context menu

ui-edit-cut = Cortar
ui-edit-copy = Copiar
ui-edit-paste = Colar
ui-edit-select-all = Selecionar tudo

## Form controls

ui-select-placeholder = Escolher
ui-password-show = Mostrar palavra-passe
ui-password-hide = Ocultar palavra-passe
ui-toast-dismiss = Dispensar

## Media playback controls

ui-media-play = Reproduzir
ui-media-pause = Pausa
ui-media-mute = Desativar som
ui-media-unmute = Ativar som
ui-media-volume = Volume
ui-media-position = Posição

## Pictures in documents

ui-remote-images-hidden = As imagens da Web estão ocultas
ui-remote-images-show = Mostrar

## Splitting a drive between Windows and Luft

ui-split-space = Espaço para o Luft
ui-split-windows-size = { $size }, { $used } em uso

## Recovery key

ui-recovery-key-label = Chave de recuperação { $key }
ui-recovery-key-save = Guardar num ficheiro
ui-recovery-key-print = Imprimir
ui-recovery-key-copy = Copiar
ui-recovery-key-saved = Guardada
ui-recovery-key-printing = Enviada para a impressora
ui-recovery-key-copied = Copiada

## Fingerprints
## Each finger has a name used as a title (the message value) and a form used inside
## a sentence (.inline), like "Place your … on the sensor." Adjust the case of .inline
## to fit those sentences.

ui-finger-right-index = Indicador direito
    .inline = indicador direito
ui-finger-left-index = Indicador esquerdo
    .inline = indicador esquerdo
ui-finger-right-thumb = Polegar direito
    .inline = polegar direito
ui-finger-left-thumb = Polegar esquerdo
    .inline = polegar esquerdo
ui-finger-right-middle = Dedo médio direito
    .inline = dedo médio direito
ui-finger-left-middle = Dedo médio esquerdo
    .inline = dedo médio esquerdo
ui-finger-right-ring = Anelar direito
    .inline = anelar direito
ui-finger-left-ring = Anelar esquerdo
    .inline = anelar esquerdo
ui-finger-right-little = Mindinho direito
    .inline = mindinho direito
ui-finger-left-little = Mindinho esquerdo
    .inline = mindinho esquerdo

ui-fingerprint-place = Coloque o { $finger } no sensor.
ui-fingerprint-swipe = Deslize o { $finger } pelo sensor.
ui-fingerprint-stage-passed = Bom. Levante o dedo e volte a colocá-lo.
ui-fingerprint-stage-passed-swipe = Bom. Deslize novamente.
ui-fingerprint-retry = Não foi possível ler bem o dedo. Tente novamente.
ui-fingerprint-swipe-too-short = Deslize um pouco mais devagar.
ui-fingerprint-not-centered = Centre o dedo no sensor.
ui-fingerprint-remove-and-retry = Levante o dedo e tente novamente.
ui-fingerprint-added = Impressão digital adicionada.
ui-fingerprint-full = O leitor não tem espaço para mais impressões digitais.
ui-fingerprint-disconnected = O leitor de impressões digitais deixou de responder. Tente novamente daqui a pouco.
ui-fingerprint-duplicate = O leitor já tem este dedo guardado, provavelmente pelo Windows ou por outra conta. Utilize outro dedo.
ui-fingerprint-failed = Não foi possível adicionar esta impressão digital. Tente novamente.

## Sizes and times

ui-time-just-now = agora mesmo
ui-time-yesterday = Ontem, { $time }
ui-power-watts = { $watts } W

## Dialog buttons

ui-dialog-cancel = Cancelar
ui-dialog-close = Fechar
ui-dialog-back = Voltar
ui-dialog-continue = Continuar
ui-dialog-done = Concluído

## Passphrases

ui-passphrase-field = Frase de acesso
ui-passphrase-confirm = Confirmar
ui-passphrase-type-again = Escreva-o novamente
ui-passphrase-length = { $min ->
    [one] Pelo menos { $min } caráter
   *[other] Pelo menos { $min } carateres
}
ui-passphrase-mismatch = As frases de acesso não coincidem

## Encryption

ui-encryption-checking = A verificar

## Password strength

ui-password-strength-minimum = { $count ->
    [one] Utilize pelo menos { $count } caráter
   *[other] Utilize pelo menos { $count } carateres
}
ui-password-strength-weak = Fraca. Palavras-passe mais longas, com várias palavras misturadas, são mais difíceis de adivinhar.
ui-password-strength-fair = Razoável. Mais alguns carateres tornam-na mais forte.
ui-password-strength-strong = Forte

## Color picker

ui-color-lightness = Luminosidade
