

disks-space-folders = Mappar

disks-space-refresh = Mät igen

disks-space-empty = Mappen är tom.

disks-space-list = Innehåll i mappen

disks-space-map = Storlek på varje objekt i mappen

disks-space-measuring =
    { $count ->
        [one] Mäter { $count } objekt
       *[other] Mäter { $count } objekt
    }

disks-space-total =
    { $count ->
        [one] { $size } i { $count } objekt
       *[other] { $size } i { $count } objekt
    }

disks-space-unreadable =
    { $count ->
        [one] Det gick inte att läsa { $count } mapp
       *[other] Det gick inte att läsa { $count } mappar
    }

disks-space-items =
    { $count ->
        [one] { $count } objekt
       *[other] { $count } objekt
    }

disks-space-small-files =
    { $count ->
        [one] { $count } liten fil
       *[other] { $count } små filer
    }

disks-space-smaller-items =
    { $count ->
        [one] { $count } mindre objekt
       *[other] { $count } mindre objekt
    }

disks-space-show = Visa i Rover

disks-space-trash = Flytta till papperskorgen

disks-space-part-files = Dina filer
    .description = Hemmappar

disks-space-part-apps = Appar
    .description = Installerade appar och det de sparar utanför hemmapparna

disks-space-part-luft = Den här versionen av Luft
    .description = Versionen som körs nu

disks-space-part-older-luft = Äldre versioner av Luft
    .description = Sparas så att du kan gå tillbaka

disks-space-part-update = Hämtad uppdatering
    .description = Installeras vid nästa omstart

disks-space-part-other = Systemfiler
    .description = Loggar, cacher och systeminställningar

disks-space-measuring-part = Mäter…

disks-space-version = Luft { $version }

disks-space-version-nightly = Luft { $version } nattbygge { $number }

disks-reclaim = Frigör utrymme

disks-reclaim-trash = Papperskorg
    .description = Det du raderat sparas tills papperskorgen töms

disks-reclaim-trash-action = Töm

disks-reclaim-downloads = Objekt i Hämtade filer som är äldre än 30 dagar
    .description =
        { $count ->
            [one] { $count } objekt som inte ändrats på en månad
           *[other] { $count } objekt som inte ändrats på en månad
        }

disks-reclaim-downloads-none = Inget i mappen Hämtade filer är så gammalt

disks-reclaim-downloads-action = Flytta till papperskorgen

disks-reclaim-caches = Appcacher
    .description = Kopior som appar sparar för att kunna starta snabbare och återskapar vid behov

disks-reclaim-caches-action = Rensa

disks-reclaim-largest = Största filerna

disks-reclaim-largest-trash = Flytta till papperskorgen
