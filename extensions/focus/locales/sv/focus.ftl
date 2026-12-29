extension-name = Focus
extension-description = En timer i aktivitetsfältet för arbetspass. Skjuter upp notiser tills du är klar
focus = Focus
length = Sessionslängd
    .description = Längden på ett nytt pass
length-15 = 15 minuter
length-25 = 25 minuter
length-45 = 45 minuter
length-60 = 1 timme
length-90 = 1 timme 30 minuter
length-short-15 = 15 min
length-short-25 = 25 min
length-short-45 = 45 min
length-short-60 = 1 h
length-short-90 = 1½ h
hold-notifications = Håll tillbaka notiser
    .description = Brådskande notiser visas fortfarande
soundscapes = Spela Ljudlandskap
    .description = Spelar upp mixen du valde senast
shortcut-toggle = Starta eller avsluta ett pass
session = Pass
taskbar = Aktivitetsfält
start = Starta
pause = Pausa
resume = Återuppta
end = Avsluta
until = Till { $time }
paused = Pausat
before-held = Notiser väntar tills du är klar
before-soundscapes = Ljudlandskap spelas upp medan du arbetar
waiting = { $count ->
    [one] En notis väntar
   *[other] { $count } notiser väntar
}
minutes-left = { $minutes } min
done-title = { $minutes ->
    [0] Mindre än en minuts fokus
    [one] En minuts fokus
   *[other] { $minutes } minuters fokus
}
done-held = { $count ->
    [one] En notis från { $apps }
   *[other] { $count } notiser från { $apps }
}
done-quiet = Inga notiser kom in
again = Ett pass till
expand-on-hover = Visa mer när pekaren hålls över
    .description = Visar återstående tid
