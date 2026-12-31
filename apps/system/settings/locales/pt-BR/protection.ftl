## Shared buttons

settings-protection-cancel = Cancelar
settings-protection-close = Fechar
settings-protection-restart = Reiniciar
settings-protection-remove = Remover
settings-protection-turn-on = Ativar
settings-protection-set-up = Configurar

## Privacy: screen lock

settings-privacy-screen-lock = Bloqueio de tela
settings-privacy-screen-off = A tela se desliga
settings-privacy-screen-off-never = Nunca
settings-privacy-lock-when-off = Bloquear a tela quando ela se desligar
settings-privacy-lock-after = Bloquear após
settings-privacy-lock-after-hint = Quanto tempo esperar depois que a tela se desliga
settings-privacy-lock-immediately = Imediatamente

## Privacy: location, camera and microphone

settings-privacy-app-access = Acesso dos apps
settings-privacy-location-services = Serviços de localização
settings-privacy-location-services-hint = Permite que os apps saibam onde você está, para mapas, clima e fusos horários
settings-privacy-camera-allow = Permitir que os apps usem a câmera
settings-privacy-microphone-allow = Permitir que os apps usem o microfone

## Privacy: file history

settings-privacy-file-history = Histórico de arquivos
settings-privacy-remember-files = Lembrar arquivos usados recentemente
settings-privacy-keep-history = Manter o histórico por
settings-privacy-keep-forever = Para sempre
settings-privacy-clear-history = Limpar histórico
settings-privacy-clear = Limpar
settings-privacy-clear-title = Limpar o histórico de arquivos?
settings-privacy-clear-description = Os apps não vão mais mostrar os arquivos que você abriu recentemente. Os arquivos continuam onde estão.

## Privacy: trash and temporary files

settings-privacy-cleanup = Lixeira e arquivos temporários
settings-privacy-empty-trash = Esvaziar a Lixeira automaticamente
settings-privacy-delete-temp = Excluir arquivos temporários automaticamente
settings-privacy-delete-temp-hint = Seus arquivos em pastas temporárias que nada usou nos últimos tempos
settings-privacy-delete-after = Excluir após

## Security: summary at the top of the page

settings-security-protections = Proteções
settings-security-protected = Seu dispositivo está protegido
settings-security-could-be-safer = Seu dispositivo poderia estar mais seguro
settings-security-not-encrypted-description = O disco não está criptografado, então qualquer pessoa que o retirar pode ler seus arquivos.
settings-security-firmware-ready-description = Há atualizações de firmware para o seu hardware prontas em Atualizações.
settings-security-encrypted-secure-boot = O disco está criptografado e o Secure Boot verifica como ele inicia.
settings-security-encrypted = O disco está criptografado.

## Security: protections

settings-security-secure-boot = Secure Boot
settings-security-secure-boot-description = Só software confiável pode iniciar este computador
settings-security-chip = Chip de segurança
settings-security-chip-description = Guarda as chaves com segurança e verifica como este computador iniciou
settings-firmware-updates-ready = Há atualizações de firmware prontas
settings-firmware-updates-count = { $count ->
    [one] { $count } atualização para o seu hardware em Atualizações
   *[other] { $count } atualizações para o seu hardware em Atualizações
}

## Security: signed startup

settings-security-signed-startup = Inicialização assinada
settings-security-signed-startup-on = O menu de inicialização e o sistema estão assinados para este computador
settings-security-signed-startup-purpose = Só permite iniciar software assinado para este computador
settings-security-signed-startup-restart = Passa a valer depois que você reiniciar
settings-security-try-again = Tentar novamente

## Security: games with anti-cheat

settings-security-anti-cheat = Jogos com antitrapaça
settings-security-anti-cheat-ready = Pronto para jogos com antitrapaça
settings-security-anti-cheat-removing = Remova as outras chaves na tela azul ao reiniciar
settings-security-anti-cheat-luft-key = A Epic ainda precisa adicionar a chave do Luft à lista dela
settings-security-anti-cheat-ready-description = Os jogos podem verificar como este computador iniciou

## Security: steps on the blue startup screen

settings-security-key-steps-remove = Remova as chaves ao reiniciar
settings-security-key-steps-remove-description = Depois que você reiniciar, uma tela azul vai perguntar sobre a remoção de chaves. Ela só espera 10 segundos, então pressione qualquer tecla assim que ela aparecer.
settings-security-key-enter = Enter
settings-security-key-code = Código { $code }
settings-security-key-steps-remove-missed = Se você perder o momento, o computador inicia normalmente e você pode tentar de novo aqui.
settings-security-later = Mais tarde
settings-security-restart-now = Reiniciar agora

## Security: hardware security level

settings-security-hardware = Segurança do hardware
settings-security-hardware-level-0 = O hardware tem poucas das proteções que poderia ter
settings-security-hardware-level-1 = O hardware tem as proteções básicas
settings-security-hardware-level-2 = O hardware tem as proteções importantes
settings-security-hardware-level-3 = O hardware está bem protegido
settings-security-hardware-level-4 = O hardware se protege enquanto funciona
settings-security-hardware-level-5 = O hardware se protege e consegue comprovar isso
settings-security-hardware-description = { $summary }, nível { $level } de { $highest }.
settings-security-hardware-next = Para o próximo nível
settings-security-hardware-highest = Este é o nível mais alto que existe.
settings-security-hardware-inactive = Inativas no momento
settings-security-hardware-fix-maker = { $count ->
    [one] Só o fabricante do computador pode adicionar isto, geralmente com uma atualização de firmware:
   *[other] Só o fabricante do computador pode adicionar estas, geralmente com uma atualização de firmware:
}
settings-security-hardware-fix-firmware = { $count ->
    [one] Isto pode ser ativado nas configurações de firmware do computador:
   *[other] Estas podem ser ativadas nas configurações de firmware do computador:
}
settings-security-hardware-fix-system = { $count ->
    [one] Isto depende de como o sistema está configurado:
   *[other] Estas dependem de como o sistema está configurado:
}
settings-security-hardware-fix-unknown = { $count ->
    [one] Isto não está disponível neste computador:
   *[other] Estas não estão disponíveis neste computador:
}

## Device encryption

settings-encryption = Criptografia do dispositivo
settings-encryption-not-encrypted = Desativada
settings-encryption-starts-differently = Este computador agora inicia de outro jeito

## Device encryption: other drives

settings-encryption-drives = Outras unidades
settings-encryption-drives-hint = Criptografe outras unidades e pen drives em Discos
settings-encryption-drive-encrypting = Criptografando uma unidade, { $percent } concluído
settings-encryption-drive-encrypting-paused = Criptografando uma unidade, pausado em { $percent }
settings-encryption-drive-decrypting = Descriptografando uma unidade, { $percent } concluído
settings-encryption-drive-decrypting-paused = Descriptografando uma unidade, pausado em { $percent }
settings-encryption-drives-auto-unlock = { $count ->
    [one] { $count } unidade criptografada é desbloqueada com este computador
   *[other] { $count } unidades criptografadas são desbloqueadas com este computador
}

## Passwords and keys (the keyring)

settings-passwords-title = Senhas e chaves
settings-passwords-not-running = O Chaveiro não está em execução
settings-passwords-locked = Bloqueado
settings-passwords-contents = { $count ->
    [0] Nada salvo ainda
    [one] { $count } senha ou chave
   *[other] { $count } senhas e chaves
}
settings-passwords-protected-chip = Protegido pela sua senha e pelo chip de segurança
settings-passwords-protected = Protegido pela sua senha
settings-passwords-unlock = Desbloquear
settings-passwords-lock = Bloquear
settings-passwords-seal-title = Selar com o chip de segurança
settings-passwords-seal-description = Cópias delas não podem ser abertas em outro computador
settings-passwords-seal = Selar
settings-passwords-fingerprint-on = Desbloqueia com a sua impressão digital
settings-passwords-fingerprint-on-description = Entrar com ela também desbloqueia suas senhas
settings-passwords-fingerprint = Desbloquear com a impressão digital
settings-passwords-fingerprint-description = Adicione primeiro uma impressão digital em Usuários
settings-passwords-pin = Pedir um PIN depois da impressão digital
settings-passwords-pin-locked = Desbloqueie o Chaveiro para alterar isto
settings-passwords-pin-description = Assim, só a impressão digital não basta para desbloqueá-las
settings-passwords-lock-with-screen = Bloquear junto com a tela
settings-passwords-apps = Logins e atividade de apps
settings-passwords-apps-locked = Desbloqueie o Chaveiro para vê-los
settings-passwords-apps-description = O que os apps guardam aqui e quando usaram
settings-passwords-apps-allowed = Quais apps podem usar suas senhas
settings-passwords-apps-allowed-hint = Definido em Apps

## Passwords and keys: apps with access

settings-passwords-stores = Logins de apps
settings-passwords-stores-count = { $count ->
    [one] { $count } login salvo
   *[other] { $count } logins salvos
}
settings-passwords-forget = Esquecer
settings-passwords-forget-title = Esquecer o que { $app } salvou?
settings-passwords-forget-description = { $app } perde os logins que guardou aqui, então talvez você precise entrar nele de novo.

## Passwords and keys: recent access

settings-passwords-history = Acessos recentes
settings-passwords-history-read = { $app } usou “{ $item }”
settings-passwords-history-read-unnamed = { $app } usou uma senha salva
settings-passwords-history-saved = { $app } salvou “{ $item }”
settings-passwords-history-saved-unnamed = { $app } salvou uma senha
settings-passwords-history-deleted = { $app } excluiu “{ $item }”
settings-passwords-history-deleted-unnamed = { $app } excluiu uma senha salva
settings-passwords-history-denied = { $app } não teve permissão para usar “{ $item }”
settings-passwords-history-denied-unnamed = { $app } não teve permissão para usar uma senha salva
settings-passwords-history-signed = { $app } assinou com “{ $item }”
settings-passwords-history-signed-unnamed = { $app } assinou com uma senha salva
settings-passwords-history-clear = Limpar histórico
settings-passwords-history-clear-button = Limpar
settings-passwords-history-clear-title = Limpar os acessos recentes?
settings-passwords-history-clear-confirm = A lista de quais apps usaram o Chaveiro e quando será apagada. Suas senhas e chaves salvas continuam como estão.

## Passwords and keys: SSH keys

settings-passwords-ssh = Chaves SSH
settings-passwords-ssh-unnamed = Chave sem nome
settings-passwords-ssh-in-chip = Guardada no chip de segurança
settings-passwords-ssh-added = Adicionada { $when }
settings-passwords-ssh-confirm = Perguntar antes de cada uso
settings-passwords-ssh-confirm-label = Perguntar antes de cada uso de { $name }
settings-passwords-ssh-add-row = Adicionar uma chave
settings-passwords-ssh-remove-title = Remover “{ $name }”?
settings-passwords-ssh-remove-chip = Ela só existe no chip de segurança deste computador, então será perdida para sempre. Servidores que só aceitam esta chave não vão mais deixar você entrar com ela.
settings-passwords-ssh-remove-description = Servidores que só aceitam esta chave não vão mais deixar você entrar com ela. Não é possível desfazer.
settings-passwords-ssh-add-title = Adicionar uma chave SSH
settings-passwords-ssh-add-description = Uma nova chave é criada neste computador. Copie a chave pública dela para os servidores em que você quer entrar.
settings-passwords-ssh-name = Nome
settings-passwords-ssh-name-placeholder = Por exemplo, notebook do trabalho
settings-passwords-ssh-chip = Guardar no chip de segurança
settings-passwords-ssh-chip-description = Ela nunca poderá ser copiada deste computador, nem mesmo por você
settings-passwords-ssh-chip-unsupported = O chip de segurança deste computador não comporta chaves SSH
settings-passwords-ssh-add = Adicionar chave
