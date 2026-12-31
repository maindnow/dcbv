# Desert Convoy: Broken Valley (DCBV)

Browser-Shooter auf einer Wüstenkarte von 1 km²: zwei Teams, fünf Flaggen, Bots, Buggy, Panzer und zwei Helikopter. Eigenständiges Spiel mit eigenen Namen, Modellen, Tönen und eigener Musik.

## Spielen

<!-- anleitung -->
**[DesertConvoy.zip herunterladen](https://github.com/maindnow/dcbv/raw/download/DesertConvoy.zip)**

### Allein spielen

1. DesertConvoy.zip herunterladen und entpacken.
2. «DesertConvoy.html» doppelklicken. Am besten läuft das Spiel in Chrome: Öffnet sich ein anderer Browser, klick mit rechts auf die Datei und wähl unter «Öffnen mit» Google Chrome.
3. Kurz warten und «Sofort spielen» klicken. Beim ersten Start misst das Spiel deinen Computer und wählt die Grafikstufe.

### Mit Freunden spielen

1. Eine Person startet das Spiel für alle: Doppelklick auf «Start-Mac.command» oder «Start-Windows.bat», auf Linux «start-linux.sh». Fehlt Node.js auf dem Computer, lädt der Starter es einmal aus dem Internet (rund 50 MB).
2. Im Spiel «Mit Freunden im selben Netz» wählen und die Runde eröffnen.
3. Die angezeigte Adresse weitergeben. Die anderen sind im selben WLAN, öffnen sie im Browser und treten bei. Sie brauchen keinen Download. Bis zu 8 Leute spielen mit.

### Wenn etwas klemmt

- Mac sperrt den Starter: Systemeinstellungen öffnen, «Datenschutz & Sicherheit», ganz unten «Dennoch öffnen».
- Windows warnt vor dem Starter: «Weitere Informationen» und «Trotzdem ausführen» klicken. Fragt die Firewall nach, private Netzwerke erlauben.
- Das Spiel ruckelt: unter «Einstellungen» die Grafikstufe «Niedrig» wählen.

### So gewinnst du

- Nimm Flaggen ein: Bleib im Kreis stehen, bis sie deinem Team gehört. Zu mehreren geht es schneller.
- Hält dein Team mehr Flaggen, verliert der Gegner laufend Tickets. Wer zuerst bei null ist, verliert.
- Steig ein: Freie Fahrzeuge sind markiert. Geh hin und drück E. Oder wähl das Fahrzeug direkt vor dem Einsatz.
- Nach einem Abschuss wählst du Klasse und Ort neu.
<!-- /anleitung -->

Die Anleitung steht auch im Spiel unter «Anleitung» und als `ANLEITUNG.txt` im ZIP. Chrome nutzt WebGPU. Bietet der Browser das nicht an, wechselt das Spiel auf WebGL2. Wer das ganze Repo lädt, startet mit denselben Startern aus dem Hauptordner.

## Entwickeln

```bash
npm install
```

```bash
npm run dev
```

Danach http://localhost:5173 öffnen. `npm run spiel` baut den Ordner `spiel/` für die Starter, `npm run datei` die Einzeldatei, `npm run zip` das ZIP zum Weitergeben. Die Anleitung für Spiel, README und ZIP steht in `src/ui/anleitung.js`. Nach Änderungen an Karte oder Bauten zuerst `node tools/world/bake_ao.mjs`, dann `npm run nav`.

## Steuerung am Computer

| Taste | Wirkung |
|---|---|
| W A S D, Maus | gehen, umsehen |
| Linke / rechte Maustaste | feuern / genau zielen |
| Shift, Leertaste, C | sprinten, springen, ducken |
| R, G, 1 bis 4, Mausrad | nachladen, Granate, Waffe wechseln |
| E | ein- und aussteigen |
| 1 bis 5 im Fahrzeug | Sitz wechseln |
| Q, V, H | Ziel markieren, Aussenansicht, Lasthaken |
| M, N, Esc | nächster Titel, Radio aus, Pause |

Helikopter: Maus neigt, W/S gibt Schub, A/D dreht. Im Kampfheli Hornisse fliegt eine Person und schiesst Raketen, die zweite steuert die Bugkanone. Fehlt jemand, übernimmt ein Bot.

Auf Handy und Tablet erscheinen Knöpfe auf dem Bildschirm.

## Ausrüstung

- Pistolen: P9 Sperling, R44 Basalt
- Langwaffen: AR-20 Falke, LMG-7 Amboss, SR-12 Lanze, SG-8 Brecher
- Zubehör: Reflexvisier, Zielfernrohr 4x und 8x, Schalldämpfer, Vordergriff, Lasermodul
- Geräte: Raketenrohr, Granaten, Sanitätstasche, Schweissbrenner
- Fahrzeuge: Skarab (Buggy), Dogge (Panzer), Reiher (Lastenheli mit Haken), Hornisse (Kampfheli)

## Eigene Mods

Waffen, Fahrzeuge, Klassen, Karte und Musik sind JSON-Dateien. Beispiel: `public/mods/beispiel/`, geladen mit `?mod=beispiel`. Beschreibung in [docs/ARCHITEKTUR.md](docs/ARCHITEKTUR.md).

## Prüfen

```bash
npm test
```

`tests/browser/` enthält Prüfungen mit echten Tasten und Mausbewegungen, `tools/shots/technik.cjs` misst die Wirkung jeder Grafiktechnik. Herkunft und Lizenzen der Grafikdaten: [docs/QUELLEN.md](docs/QUELLEN.md).
