### Network, Bluetooth and Accounts panels

## Network: shared words

settings-network-save = Spara
settings-network-saving = Sparar
settings-network-cancel = Avbryt
settings-network-connect = Anslut
settings-network-disconnect = Koppla från
settings-network-optional = Valfritt
settings-network-automatic = Automatiskt
settings-network-name = Namn
settings-network-password = Lösenord
settings-network-password-saved = Sparat lösenord
settings-network-username = Användarnamn
settings-network-router = Router
settings-network-dns-servers = DNS-servrar
settings-network-private-key = Privat nyckel
settings-network-connection-settings = Anslutningsinställningar
settings-network-connect-failed = Det gick inte att ansluta

## Network: connection states

settings-network-link-connected = Ansluten
settings-network-link-connecting = Ansluter
settings-network-link-disconnected = Inte ansluten
settings-network-link-unplugged = Ingen kabel ansluten

## Network: Wi‑Fi security types

settings-network-security-open = Ingen
settings-network-security-owe = Förbättrat öppet nätverk
settings-network-security-wep = WEP
settings-network-security-psk = WPA2-Personal
settings-network-security-sae = WPA3-Personal
settings-network-security-enterprise = Företag (Enterprise)

## Network: signal and radio details

settings-network-signal-excellent = Utmärkt
settings-network-signal-good = Bra
settings-network-signal-fair = Godtagbar
settings-network-signal-weak = Svag
settings-network-band-channel = GHz · Kanal { $channel }
settings-network-radio-band = { $band } GHz

## Network: details rows of a connection

settings-network-detail-signal = Signal
settings-network-detail-band = Band
settings-network-detail-speed = Länkhastighet
settings-network-detail-access-point = Åtkomstpunkt
settings-network-detail-ipv4 = IP-adress
settings-network-detail-ipv6 = IPv6-adress
settings-network-detail-router = Router
settings-network-this-computer = Den här datorn
settings-network-detail-dns = DNS
settings-network-detail-mac = Maskinvaruadress
settings-network-details = Detaljer
settings-network-traffic = Nätverkstrafik
settings-network-down = Ned
settings-network-up = Upp

## Network panel

settings-network-wifi = Wi-Fi
settings-network-wifi-hardware-off = Avstängt med en fysisk omkopplare
settings-network-wifi-connected = Ansluten till { $network }
settings-network-airplane = Flygplansläge
settings-network-airplane-hardware = Påslaget med en fysisk omkopplare
settings-network-known = Kända nätverk
settings-network-known-count = { $count ->
        [one] { $count } sparat nätverk
       *[other] { $count } sparade nätverk
    }
settings-network-known-in-range = Inom räckhåll
settings-network-ethernet = Ethernet
settings-network-ethernet-named = Ethernet ({ $name })
settings-network-phone = Telefon
settings-network-wired-connected = Ansluten · { $speed }
settings-network-empty = Inga nätverksanslutningar
    .description = Anslut en nätverkskabel eller en Wi-Fi-adapter för att komma ut på internet
settings-network-proxy = Proxy
    .description = Skicka webbtrafik via en annan server. Behövs ofta på jobb- och skolnätverk.
settings-network-wifi-others = Andra nätverk
settings-network-more = Fler nätverksinställningar

## Network: Wi‑Fi networks

settings-network-wifi-saved = Sparat
settings-network-wifi-enterprise = Logga in med ett jobb- eller skolkonto
settings-network-wifi-connect-failed = Det gick inte att ansluta till nätverket
settings-network-wifi-saved-password-failed = Det sparade lösenordet fungerade inte. Ange det igen.
settings-network-wifi-settings = Nätverksinställningar
settings-network-wifi-searching = Söker efter nätverk
settings-network-hidden = Anslut till ett dolt nätverk
settings-network-hidden-open = Anslut till ett dolt nätverk…
settings-network-hidden-name = Nätverksnamn

## Network: joining a Wi‑Fi network

settings-network-join = Anslut till ”{ $network }”
settings-network-join-enterprise = Logga in med ditt jobb- eller skolkonto.
settings-network-join-password = Ange lösenordet för nätverket.
settings-network-join-failed = Det gick inte att ansluta till nätverket.
settings-network-join-sign-in-failed = Det gick inte att logga in. Kontrollera användarnamn och lösenord.
settings-network-join-wrong-password = Lösenordet fungerade inte. Kontrollera det och försök igen.

## Network: connection settings page

settings-network-forget = Glöm det här nätverket
    .button = Glöm
settings-network-remove-vpn = Ta bort den här VPN-anslutningen
settings-network-remove-connection = Ta bort den här anslutningen
settings-network-forget-title = Glöm { $network }?
settings-network-forget-description = Du behöver nätverkets lösenord för att ansluta igen.
settings-network-remove-title = Ta bort { $name }?
settings-network-remove-description = Dess inställningar och nycklar raderas.
settings-network-remove-action = Ta bort

settings-network-general = Allmänt
settings-network-autoconnect = Anslut automatiskt
settings-network-autoconnect-wifi = Anslut till nätverket när det är inom räckhåll
settings-network-autoconnect-wired = Anslut så snart en kabel kopplas in
settings-network-autoconnect-vpn = Anslut när datorn är online
settings-network-autoconnect-other = Anslut när den är tillgänglig
settings-network-all-users = Tillgänglig för alla
    .description = Alla som loggar in här kan använda den
settings-network-metered = Anslutning med datapriser
settings-network-metered-automatic = Identifiera automatiskt
settings-network-metered-yes = Med datapriser
settings-network-metered-no = Utan datapriser

settings-network-security = Säkerhet
settings-network-security-type = Säkerhetstyp

settings-network-advanced = Avancerat
settings-network-edit = Redigera
settings-network-ip-edit = Inställningar för { $family }
settings-network-private-address = Privat adress
settings-network-hardware-address = Maskinvaruadress
settings-network-mac-random = Ny adress varje gång
settings-network-mac-stable = Samma adress för det här nätverket
settings-network-mac-private-off = Av
settings-network-mac-builtin = Inbyggd adress
settings-network-mac-custom = Anpassad adress
settings-network-mtu = Största paketstorlek (MTU)
    .description = Lämna tomt om inte nätverket kräver en viss storlek
    .label = MTU

## Network: IPv4 and IPv6 settings
## $family is "IPv4" or "IPv6".

settings-network-ip-method = Metod
    .label = { $family }-metod
settings-network-ip-dhcp = Automatiskt, endast adresser
settings-network-ip-manual = Manuellt
settings-network-ip-link-local = Endast länklokal
settings-network-ip-shared = Delas med andra enheter
settings-network-ip-ignore = Hanteras inte
settings-network-ip-disabled = Av
settings-network-ip-addresses = Adresser
    .description = Var och en med sitt prefix, till exempel { $example }
settings-network-ip-address = Adress { $number }
settings-network-ip-remove-address = Ta bort adress
settings-network-ip-add-address = Lägg till adress
settings-network-ip-router = { $family }-router
settings-network-ip-automatic-dns = Automatisk DNS
    .description = Använd de DNS-servrar som nätverket föreslår
settings-network-ip-dns-first = Används före de föreslagna
settings-network-ip-dns-separate = Skilj adresserna åt med kommatecken
settings-network-ip-dns-servers = DNS-servrar för { $family }
settings-network-ip-search-domains = Sökdomäner
    .description = Används när ett namn saknar domän, till exempel ”skrivare”
    .label = Sökdomäner för { $family }
settings-network-ip-automatic-routes = Automatiska rutter
    .description = Använd de rutter som nätverket föreslår
settings-network-ip-routes = Rutter
    .description = Skicka trafik till vissa nätverk via en annan router
settings-network-ip-add-route = Lägg till rutt
settings-network-route-network = Nätverk
settings-network-route-priority = Prioritet
settings-network-route-remove = Ta bort rutt

## Network: work or school (802.1X) sign-in

settings-network-eap = Autentisering
settings-network-eap-peap = Skyddad EAP (PEAP)
settings-network-eap-ttls = Tunnlad TLS (TTLS)
settings-network-eap-tls = Certifikat (TLS)
settings-network-eap-inner = Inre autentisering
settings-network-client-certificate = Ditt certifikat
settings-network-private-key-password = Lösenord för privat nyckel
    .placeholder = Om nyckeln har ett
settings-network-anonymous-identity = Anonym identitet
    .description = Lämna tomt om inte nätverket kräver det
settings-network-ca = CA-certifikat
    .description = Bekräftar att du ansluter till det riktiga nätverket
settings-network-ca-system = Använd systemets certifikat
settings-network-ca-file = Välj en fil …
settings-network-ca-another-file = Välj en annan fil …
settings-network-ca-none = Kontrollera inte
settings-network-unverified = Osäkert. Vem som helst kan utge sig för att vara detta nätverk.
settings-network-choose-file = Välj …
settings-network-server-domain = Serverdomän
    .description = Anslut bara till servrar i den här domänen

## Network: form errors
## $example is an address in the right format, like 192.168.1.1.

settings-network-error-name = Ange ett namn
settings-network-error-no-addresses = Lägg till minst en adress
settings-network-error-address = Ange en adress med prefix, till exempel { $example }
settings-network-error-router = Ange en routeradress, till exempel { $example }
settings-network-error-dns = ”{ $address }” är inte en giltig adress
settings-network-error-search-domain = ”{ $domain }” är inte en giltig domän
settings-network-error-route = Ange ett nätverk, till exempel { $example }
settings-network-error-priority = Ange prioriteten som ett heltal
settings-network-error-username = Ange ditt användarnamn
settings-network-error-domain = Ange en domän, till exempel example.com
settings-network-error-certificate = Välj ditt certifikat
settings-network-error-private-key = Välj din privata nyckel
settings-network-error-mtu = Ange ett tal mellan { $lowest } och { $highest } eller lämna fältet tomt
settings-network-error-mac = Ange en adress som 12:34:56:78:9A:BC
settings-network-error-password = Ange ditt lösenord
settings-network-error-password-length = { $count ->
        [one] Använd minst { $count } tecken
       *[other] Använd minst { $count } tecken
    }

## Network: proxy

settings-network-proxy-off = Av
settings-network-proxy-manual = Manuellt
settings-network-proxy-url = Konfigurationsadress
settings-network-proxy-http = Webb (HTTP)
settings-network-proxy-https = Säker webb (HTTPS)
settings-network-proxy-socks = SOCKS
settings-network-proxy-server = Server
    .label = Server för { $protocol }
settings-network-proxy-port = Port
    .label = Port för { $protocol }
settings-network-proxy-skip = Använd inte proxyn för
settings-network-proxy-error-url = Ange en webbadress, till exempel http://example.com/proxy.pac
settings-network-proxy-error-host = Ange bara servernamnet, till exempel proxy.example.com
settings-network-proxy-error-port = Ange en port från 1 till 65535
settings-network-proxy-save-failed = Det gick inte att spara proxyinställningarna
settings-network-firewall-summary-home = { $network } är ett hemnätverk
settings-network-firewall-summary-public = { $network } är ett offentligt nätverk
settings-network-firewall = Brandvägg
    .description = Enheter i ett nätverk når bara det du tillåter.
settings-network-firewall-how = Så fungerar det
settings-network-firewall-how-done = Klar
settings-network-firewall-how-networks = Hemnätverk och offentliga nätverk
    .description = Alla nätverk räknas som offentliga tills du väljer något annat. I hemnätverk kan enheter hitta datorn och nå apparna du tillåtit där. I offentliga nätverk, till exempel på ett kafé eller hotell, når de bara apparna du tillåtit överallt och datorn förblir dold.
settings-network-firewall-how-apps = Appar
    .description = Första gången en app väntar på anslutningar från andra enheter frågar Luft om de ska släppas in. Glöm en apps svar för att få frågan igen.
settings-network-firewall-how-post = Post
    .description = Post släpps in i hemnätverk medan datorn går att hitta. Välj Ingen i Posts inställningar för att stänga åtkomsten.
settings-network-firewall-how-extensions = Tillägg
    .description = Tillägg som tar emot anslutningar från enheter i nätverket släpps in i hemnätverk medan de är på.
settings-network-firewall-how-services = Tjänster
    .description = För tjänster som körs utan en app, till exempel en webb- eller filserver, behöver du öppna en port här.
settings-network-firewall-home = Hemma
settings-network-firewall-public = Offentligt
settings-network-firewall-unchosen = Räknas som offentligt tills du väljer
settings-network-firewall-offline = Inte ansluten till ett nätverk
settings-network-firewall-apps = Appar
settings-network-firewall-post = Post
settings-network-firewall-post-open = Öppet i hemnätverk
settings-network-firewall-post-closed = Stängt eftersom ingen kan hitta datorn
settings-network-firewall-forget = Glöm { $app }
settings-network-firewall-apps-none = Ingen app har frågat ännu
settings-network-firewall-access-home = Hemnätverk
settings-network-firewall-access-anywhere = Alla nätverk
settings-network-firewall-access-blocked = Inte tillåtet
settings-network-firewall-access-label = Nätverk som kan ansluta till { $app }
settings-network-firewall-program = Program på datorn
settings-network-firewall-services = Tjänster
settings-network-firewall-extensions = Tillägg
settings-network-firewall-extension-ports = { $count ->
    [one] Port { $ports }
   *[other] Portar { $ports }
}
settings-network-firewall-tcp = TCP
settings-network-firewall-udp = UDP
settings-network-firewall-close-port = Stäng den här porten
settings-network-firewall-open-port = Öppna en port
    .description = För en tjänst på datorn, till exempel en webb- eller filserver
settings-network-firewall-open-port-open = Öppna en port…
settings-network-firewall-port-number = Port
settings-network-firewall-protocol = Protokoll
settings-network-firewall-open = Öppna
settings-network-firewall-opening = Öppnar
settings-network-firewall-error-port = Ange en port från 1 till 65535
settings-post-visibility = Vem kan hitta den här datorn
settings-post-visibility-no-one = Ingen
settings-post-visibility-your-devices = Dina enheter
settings-post-visibility-everyone = Alla
settings-post-public = { $network } är ett offentligt nätverk
    .description = Enheter i närheten kan inte hitta den här datorn här.
settings-post-make-home = Gör det till ett hemnätverk
settings-post-name = Namn
    .description = Vad andra enheter kallar den här datorn
settings-post-folder = Spara mottagna filer i
settings-post-folder-default = Hämtade filer
settings-post-folder-downloads = Använd Hämtade filer
settings-post-devices = Dina enheter
settings-post-remove = Ta bort { $device }
settings-post-add-open = Lägg till en enhet…
settings-post-pair = Lägg till en enhet
    .description = Skicka något till { $name } med LocalSend på den andra enheten och ange den här PIN-koden när du blir ombedd.
settings-post-pair-waiting = Väntar på enheten
settings-post-copy-text = Lägg text från dina enheter i urklipp
settings-post-copy-picture = Lägg även en enskild bild som någon skickar i urklipp
settings-post-localsend = Andra enheter behöver ha LocalSend på samma nätverk.
settings-post-localsend-link = Hämta LocalSend

## Network: VPN

settings-network-vpn = VPN
settings-network-vpn-off = Av
settings-network-vpn-none = Inte konfigurerat
settings-network-vpn-import = Importera från en fil
    .description = WireGuard, OpenVPN och andra VPN-konfigurationsfiler
settings-network-vpn-importing = Importerar
settings-network-vpn-add = Lägg till ett VPN
settings-network-wireguard = Konfigurera WireGuard
settings-network-wireguard-open = Konfigurera WireGuard…
    .description = Med nycklarna och servern från din leverantör
settings-network-wireguard-dialog = Du får uppgifterna från din VPN-leverantör eller av den som äger servern.
settings-network-wireguard-name-example = Hemma-VPN
settings-network-wireguard-public-key = Offentlig nyckel { $key }
settings-network-wireguard-public-key-pending = Den publika nyckeln visas här så att du kan dela den
settings-network-wireguard-copy = Kopiera offentlig nyckel
settings-network-wireguard-copied = Kopierad
settings-network-wireguard-generate = Skapa en ny nyckel
settings-network-wireguard-addresses = Datorns adresser i VPN-nätverket
settings-network-wireguard-server-key = Serverns offentliga nyckel
settings-network-wireguard-endpoint = Serveradress
settings-network-wireguard-allowed-ips = Tillåtna IP-adresser
    .description = Trafik till de här intervallen går genom VPN-nätverket
settings-network-wireguard-preshared-key = I förväg delad nyckel
    .description = Skyddar inspelad trafik mot framtida kvantdatorer
settings-network-wireguard-no-preshared-key = Ingen i förväg delad nyckel
    .description = Trafik som spelas in i dag kan dekrypteras av framtida kvantdatorer
settings-network-wireguard-add-preshared-key = Lägg till nyckel
settings-network-wireguard-preshared-key-dialog = Be serverns ägare om samma nyckel som ägaren angav för dig.
settings-network-wireguard-keepalive = Intervall för att hålla anslutningen öppen
    .description = Hjälper till att hålla anslutningen öppen bakom en router
    .placeholder = Valfritt, i sekunder
settings-network-wireguard-add = Lägg till
settings-network-wireguard-adding = Lägger till
settings-network-wireguard-error-private-key = Ange eller skapa en privat nyckel
settings-network-wireguard-error-addresses = Ange minst en adress
settings-network-wireguard-error-server-key = Ange serverns offentliga nyckel
settings-network-wireguard-error-endpoint = Ange serverns adress och port
settings-network-wireguard-error-allowed-ips = Ange minst ett intervall
settings-network-wireguard-error-keepalive = Ange ett antal sekunder
settings-network-wireguard-error-preshared-key = Ange hela nyckeln, 44 tecken

## Bluetooth panel

settings-bluetooth-hardware-off = Avstängt med en fysisk omkopplare
settings-bluetooth-power-on-failed = Det gick inte att slå på Bluetooth
settings-bluetooth-power-off-failed = Det gick inte att stänga av Bluetooth
settings-bluetooth-visible = Synlig för enheter i närheten
    .description = Låter telefoner och datorer hitta den här datorn
settings-bluetooth-visible-as = Visas som ”{ $name }”
settings-bluetooth-visible-duration = Förbli synlig
settings-bluetooth-visible-for = { $minutes ->
        [one] I { $minutes } minut
       *[other] I { $minutes } minuter
    }
settings-bluetooth-visible-until-off = Tills den stängs av
settings-bluetooth-visible-failed = Det gick inte att ändra om datorn är synlig
settings-bluetooth-paired = Mina enheter
settings-bluetooth-nearby = Enheter i närheten
settings-bluetooth-searching = Söker efter enheter
    .description = Försätt enheten du vill lägga till i parkopplingsläge
settings-bluetooth-blocked = Bluetooth är avstängt med en fysisk omkopplare
    .description = Slå på det med omkopplaren eller tangenten på datorn
settings-bluetooth-details = Enhetsinformation
settings-bluetooth-connected = Ansluten
settings-bluetooth-connected-battery = Ansluten · batterinivå { $battery }
settings-bluetooth-connecting = Ansluter
settings-bluetooth-pairing = Parkopplar
settings-bluetooth-forget-confirm = Vill du glömma ”{ $name }”?
    .description = Du måste parkoppla den igen för att använda den med den här datorn.
settings-bluetooth-forget = Glöm
settings-bluetooth-cancel = Avbryt
settings-bluetooth-connect = Anslut
settings-bluetooth-disconnect = Koppla från
settings-bluetooth-done = Klar

## Bluetooth: device details

settings-bluetooth-type = Typ
settings-bluetooth-battery = Batteri
settings-bluetooth-address = Adress
settings-bluetooth-autoconnect = Anslut automatiskt
    .description = När den är i närheten
settings-bluetooth-more = Fler Bluetooth-inställningar
settings-bluetooth-kind-headphones = Hörlurar
settings-bluetooth-kind-speaker = Högtalare
settings-bluetooth-kind-mouse = Mus
settings-bluetooth-kind-keyboard = Tangentbord
settings-bluetooth-kind-gamepad = Spelkontroll
settings-bluetooth-kind-phone = Telefon
settings-bluetooth-kind-computer = Dator
settings-bluetooth-kind-tablet = Surfplatta
settings-bluetooth-kind-display = Skärm
settings-bluetooth-kind-printer = Skrivare
settings-bluetooth-kind-camera = Kamera
settings-bluetooth-kind-other = Annan enhet

## Bluetooth: pairing requests
## $name is the device's name, or settings-bluetooth-request-unnamed when it has none.

settings-bluetooth-request-unnamed = enheten
settings-bluetooth-request-confirm = Vill du parkoppla med { $name }?
    .description = Kontrollera att { $name } visar samma kod.
settings-bluetooth-request-authorize = Vill du tillåta { $name } att parkoppla?
    .description = { $name } kommer att kunna ansluta till den här datorn.
settings-bluetooth-request-pin = Ange PIN-koden för { $name }
    .description = Den är ofta 0000 eller 1234.
settings-bluetooth-request-passkey = Ange koden som visas på { $name }
    .description = Skriv de sex siffrorna exakt som de visas.
settings-bluetooth-request-display = Parkoppla med { $name }
    .description = Skriv den här koden på { $name } och tryck sedan på Enter.
settings-bluetooth-pair = Parkoppla
settings-bluetooth-allow = Tillåt

## Bluetooth: devices paired in Windows on the same computer

settings-bluetooth-windows = Ta med dina enheter från Windows
    .description = { $count ->
        [one] { $devices } är parkopplad i Windows. Använd den här utan att parkoppla igen.
       *[other] { $devices } är parkopplade i Windows. Använd dem här utan att parkoppla igen.
    }
settings-bluetooth-windows-more = { $count ->
        [one] { $count } till
       *[other] { $count } till
    }
settings-network-wifi-off = Wi-Fi är avstängt
settings-network-not-connected = Inte ansluten
settings-post-choose-folder = Spara mottagna filer i
