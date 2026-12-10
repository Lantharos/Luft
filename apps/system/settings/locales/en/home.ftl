## Home, the first page of Settings, with cards that show how things are right now

# Title of the displays card when several displays are connected
settings-home-displays = { $count ->
        [one] { $count } display
       *[other] { $count } displays
    }
# Network card, $quality is a word like "Excellent" or "Weak"
settings-home-signal = { $quality } signal
settings-home-wifi-off = Wi‑Fi is off
settings-home-offline = Not connected
# Sound card, $volume is a percentage
settings-home-volume = Volume { $volume }
settings-home-muted = Muted
# Storage card, $free and $total are amounts like "612 GB"
settings-home-free = { $free } free
settings-home-total = of { $total }
# Updates card
settings-home-up-to-date = Up to date
settings-home-update-ready = Update ready
settings-home-never-checked = Never checked
# Toggles under the cards
settings-home-do-not-disturb = Do not disturb
