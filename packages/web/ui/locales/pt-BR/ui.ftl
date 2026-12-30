## Window title bar buttons (screen-reader labels)

ui-window-minimize = Minimizar
ui-window-maximize = Maximizar
ui-window-close = Fechar

## Text editing context menu

ui-edit-cut = Recortar
ui-edit-copy = Copiar
ui-edit-paste = Colar
ui-edit-select-all = Selecionar tudo

## Form controls

ui-select-placeholder = Escolher
ui-password-show = Mostrar senha
ui-password-hide = Ocultar senha
ui-toast-dismiss = Fechar

## Media playback controls

ui-media-play = Reproduzir
ui-media-pause = Pausar
ui-media-mute = Silenciar
ui-media-unmute = Ativar som
ui-media-volume = Volume
ui-media-position = Posição

## Pictures in documents

ui-remote-images-hidden = As imagens da web estão ocultas
ui-remote-images-show = Mostrar

## Splitting a drive between Windows and Luft

ui-split-space = Espaço para o Luft
ui-split-windows-size = { $size }, { $used } em uso

## Recovery key

ui-recovery-key-label = Chave de recuperação { $key }
ui-recovery-key-save = Salvar em um arquivo
ui-recovery-key-print = Imprimir
ui-recovery-key-copy = Copiar
ui-recovery-key-saved = Salva
ui-recovery-key-printing = Enviada para a impressora
ui-recovery-key-copied = Copiada

## Fingerprints
## Each finger has a name used as a title (the message value) and a form used inside
## a sentence (.inline), like "Place your … on the sensor." Adjust the case of .inline
## to fit those sentences.

ui-finger-right-index = Dedo indicador direito
    .inline = dedo indicador direito
ui-finger-left-index = Dedo indicador esquerdo
    .inline = dedo indicador esquerdo
ui-finger-right-thumb = Polegar direito
    .inline = polegar direito
ui-finger-left-thumb = Polegar esquerdo
    .inline = polegar esquerdo
ui-finger-right-middle = Dedo médio direito
    .inline = dedo médio direito
ui-finger-left-middle = Dedo médio esquerdo
    .inline = dedo médio esquerdo
ui-finger-right-ring = Dedo anelar direito
    .inline = dedo anelar direito
ui-finger-left-ring = Dedo anelar esquerdo
    .inline = dedo anelar esquerdo
ui-finger-right-little = Dedo mínimo direito
    .inline = dedo mínimo direito
ui-finger-left-little = Dedo mínimo esquerdo
    .inline = dedo mínimo esquerdo

ui-fingerprint-place = Coloque o { $finger } no sensor.
ui-fingerprint-swipe = Deslize o { $finger } pelo sensor.
ui-fingerprint-stage-passed = Muito bem. Levante o dedo e coloque-o de novo.
ui-fingerprint-stage-passed-swipe = Muito bem. Deslize de novo.
ui-fingerprint-retry = Não foi possível ler direito. Tente novamente.
ui-fingerprint-swipe-too-short = Deslize um pouco mais devagar.
ui-fingerprint-not-centered = Centralize o dedo no sensor.
ui-fingerprint-remove-and-retry = Levante o dedo e tente novamente.
ui-fingerprint-added = Impressão digital adicionada.
ui-fingerprint-full = O leitor não tem espaço para mais uma impressão digital.
ui-fingerprint-disconnected = O leitor de impressão digital parou de responder. Tente novamente daqui a pouco.
ui-fingerprint-duplicate = Este dedo já está salvo no leitor, provavelmente pelo Windows ou por outra conta. Use outro dedo.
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

ui-passphrase-field = Frase secreta
ui-passphrase-confirm = Confirmar
ui-passphrase-type-again = Digite de novo
ui-passphrase-length = { $min ->
    [one] Pelo menos { $min } caractere
   *[other] Pelo menos { $min } caracteres
}
ui-passphrase-mismatch = As frases secretas não coincidem

## Encryption

ui-encryption-checking = Verificando

## Password strength

ui-password-strength-minimum = { $count ->
    [one] Use pelo menos { $count } caractere
   *[other] Use pelo menos { $count } caracteres
}
ui-password-strength-weak = Fraca. Senhas mais longas, com várias palavras, são mais difíceis de adivinhar.
ui-password-strength-fair = Razoável. Mais alguns caracteres a deixam mais forte.
ui-password-strength-strong = Forte

## Color picker

ui-color-lightness = Luminosidade
