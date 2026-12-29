magpie-header-items = { $count ->
    [one] { $count } objekt
   *[other] { $count } objekt
}
magpie-header-position = { $position } av { $count }
magpie-header-page = Sida { $page } av { $pages }
magpie-header-show-sidebar = Visa sidofältet
magpie-header-hide-sidebar = Dölj sidofältet
magpie-header-back = Tillbaka till mappen
magpie-header-enclosing = Överordnad mapp
magpie-more = Mer
magpie-send = Skicka…
magpie-show-in-folder = Visa i mappen
magpie-open = Öppna…
magpie-open-with = Öppna med
magpie-open-with-label = Öppna med en annan app
magpie-previous = Föregående
magpie-next = Nästa
magpie-print = Skriv ut…
magpie-print-failed = Det gick inte att skriva ut detta
magpie-copied = Kopierat
magpie-panel-thumbnails = Miniatyrbilder
magpie-panel-queue = Kö
magpie-panel-pages = Sidor
magpie-welcome-title = Öppna något att titta på
magpie-welcome-body = Foton, videor, musik, PDF-filer och teckensnitt. Du kan också släppa en fil här.
magpie-unopenable-title = { $name } kan inte öppnas här
magpie-unopenable-body = Magpie visar foton, videor, musik, PDF-filer och teckensnitt.
magpie-place-pictures = Bilder
magpie-place-videos = Videor
magpie-place-music = Musik
magpie-place-documents = Dokument
magpie-open-folder = Öppna mapp…
magpie-gallery-empty = Det finns inget att visa här.
magpie-sidebar-songs = { $count ->
    [one] { $count } låt
   *[other] { $count } låtar
}
magpie-sidebar-pages = { $count ->
    [one] { $count } sida
   *[other] { $count } sidor
}
magpie-sidebar-fonts = { $count ->
    [one] { $count } teckensnitt
   *[other] { $count } teckensnitt
}
magpie-sidebar-photos = { $count ->
    [one] { $count } foto
   *[other] { $count } foton
}
magpie-sidebar-videos = { $count ->
    [one] { $count } video
   *[other] { $count } videor
}
magpie-sidebar-photos-videos =
    { $photos ->
        [one] { $photos } foto
       *[other] { $photos } foton
    }, { $videos ->
        [one] { $videos } video
       *[other] { $videos } videor
    }
magpie-photo-rotate-left = Rotera åt vänster
magpie-photo-rotate-right = Rotera åt höger
magpie-photo-details = Detaljer
magpie-photo-slideshow = Bildspel
magpie-photo-copy = Kopiera
magpie-photo-copy-failed = Det gick inte att kopiera bilden
magpie-photo-wallpaper = Använd som bakgrundsbild
magpie-photo-wallpaper-dark = Använd som bakgrundsbild för mörkt utseende
magpie-photo-wallpaper-light = Använd som bakgrundsbild för ljust utseende
magpie-photo-wallpaper-failed = Det gick inte att ändra bakgrundsbilden
magpie-photo-flip = Vänd horisontellt
magpie-photo-cant-show = Det går inte att visa bilden.
magpie-zoom-out = Zooma ut
magpie-zoom-in = Zooma in
magpie-zoom-actual-size = Faktisk storlek
magpie-zoom-fit = Anpassa till fönstret
magpie-zoom-percent = { $percent } %
magpie-details-dimensions = Mått
magpie-details-dimensions-value = { $width } × { $height } ({ $megapixels } MP)
magpie-details-size = Storlek
magpie-details-type = Typ
magpie-details-taken = Fotodatum
magpie-details-modified = Ändrad
magpie-details-camera = Kamera
magpie-details-lens = Objektiv
magpie-details-exposure = Exponering
magpie-details-aperture = ƒ/{ $aperture }
magpie-details-seconds = { $seconds } s
magpie-details-fraction = 1/{ $denominator } s
magpie-details-iso = ISO { $iso }
magpie-details-focal-length = Brännvidd
magpie-details-millimetres = { $length } mm
magpie-details-location = Plats
magpie-details-coordinates = { $latitude }, { $longitude }
magpie-details-north = { $degrees }° N
magpie-details-south = { $degrees }° S
magpie-details-east = { $degrees }° Ö
magpie-details-west = { $degrees }° V
magpie-details-map = Visa på karta
magpie-music-shuffle = Blanda
magpie-music-previous = Föregående
magpie-music-next = Nästa
magpie-music-repeat = Upprepa
magpie-music-repeat-one = Upprepa ett spår
magpie-music-stop-repeating = Sluta upprepa
magpie-music-play = Spela upp
magpie-music-pause = Pausa
magpie-music-visualizer = Visualisering
magpie-music-show = Visa musik
magpie-music-queued-one = Tillagd i kön
magpie-music-queued = { $count ->
    [one] Lade till { $count } låt i kön
   *[other] Lade till { $count } låtar i kön
}
magpie-visualizer-spectrum = Mjukt spektrum
magpie-visualizer-ring = Ring runt omslaget
magpie-visualizer-fields = Färgfält
magpie-video-play = Spela upp
magpie-video-subtitles = Undertexter
magpie-video-subtitles-off = Av
magpie-video-subtitle-named = { $language } · { $label }
magpie-video-subtitle-number = Spår { $number }
magpie-video-speed = Hastighet
magpie-video-speed-normal = Normal
magpie-video-speed-rate = { $rate }×
magpie-video-picture-in-picture = Bild i bild
magpie-video-fullscreen = Helskärm
magpie-video-leave-fullscreen = Lämna helskärmsläget
magpie-video-cant-play = Videon kan inte spelas upp.
magpie-video-unsupported = Videon använder { $codecs }, som Magpie inte kan spela upp.
magpie-video-another-app = Den kanske går att öppna i en annan app.
magpie-document-find = Sök
magpie-document-find-label = Sök i dokumentet
magpie-document-fit-width = Anpassa till bredd
magpie-document-fit-page = Anpassa till sida
magpie-document-matches = { $current } av { $total }
magpie-document-no-matches = Inga träffar
magpie-document-previous-match = Föregående träff
magpie-document-next-match = Nästa träff
magpie-document-close-find = Stäng sökningen
magpie-document-page = Sida { $page }
magpie-document-cant-open = Dokumentet kan inte öppnas.
magpie-document-damaged = Det kan vara skadat eller skyddat.
magpie-font-install = Installera
magpie-font-installed = Installerat
magpie-font-remove = Ta bort
magpie-font-use-system = Använd som systemteckensnitt
magpie-font-use-monospace = Använd som teckensnitt med fast teckenbredd
magpie-font-done-installed = { $family } har installerats
magpie-font-done-system = { $family } är nu systemteckensnittet
magpie-font-done-monospace = { $family } är nu teckensnittet med fast teckenbredd
magpie-font-done-removed = { $family } flyttades till papperskorgen
magpie-font-cant-show = { $name } kan inte visas
magpie-font-view = Visa
magpie-font-preview = Förhandsvisning
magpie-font-characters = Tecken
magpie-font-details = Detaljer
magpie-font-pangram = Flygande bäckasiner söka hwila på mjuka tuvor
magpie-font-sample = Exempeltext
magpie-font-face = Stilsnitt
magpie-font-size = Storlek
magpie-font-pixels = { $size } px
magpie-font-named-style = Namngiven stil
magpie-font-custom = Egen
magpie-font-style-characters =
    { $style } · { $count ->
        [one] { $count } tecken
       *[other] { $count } tecken
    }
magpie-font-copied = Kopierade { $character }
magpie-font-copy = Kopiera { $code }
magpie-font-family = Familj
magpie-font-style = Stil
magpie-font-weight = Vikt
magpie-font-variable = Variabelt
magpie-font-version = Version
magpie-font-designer = Formgivare
magpie-font-made-by = Skapat av
magpie-font-character-count =
    { $characters ->
        [one] { $characters } tecken
       *[other] { $characters } tecken
    }, { $glyphs ->
        [one] { $glyphs } glyf
       *[other] { $glyphs } glyfer
    }
magpie-font-format = Format
magpie-font-file = Fil
magpie-font-file-value = { $name }, { $size }
magpie-font-copyright = Upphovsrätt
magpie-font-license = Licens
magpie-font-read-license = Läs licensen
magpie-dialog-open-folder = Öppna mapp
