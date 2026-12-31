# Desert Convoy: Broken Valley (DCBV)

Browser-Shooter auf einer Wüstenkarte von 1 km²: zwei Teams, fünf Flaggen, Bots, Buggy, Panzer und zwei Helikopter. Eigenständiges Spiel mit eigenen Namen, Modellen, Tönen und eigener Musik.

## Spielen ohne Installation

- **Eine Datei:** [`DesertConvoy.html`](https://github.com/maindnow/dcbv/blob/download/DesertConvoy.html) herunterladen (81 MB, Knopf «Download raw file») und mit Chrome öffnen. Das ganze Spiel steckt darin. Allein gegen Bots, ohne Internet.
- **Ordner:** Repo herunterladen und `Start-Mac.command`, `Start-Windows.bat` oder `start-linux.sh` doppelt anklicken. Der Starter öffnet das Spiel im Browser. Fehlt Node.js, lädt er es einmal von nodejs.org in den Spielordner.

Beim Start misst das Spiel deinen Computer und wählt die Grafikstufe. In den Einstellungen lässt sie sich ändern. Chrome nutzt WebGPU. Bietet der Browser das nicht an, wechselt das Spiel auf WebGL2.

## Mit Freunden spielen

Alle sind im selben WLAN. Eine Person öffnet das Spiel über den Starter und eröffnet eine Runde. Die anderen öffnen die Adresse, die der Starter anzeigt, und treten bei. Fragt die Windows-Firewall nach, gib Node für private Netzwerke frei. Die Einzeldatei spielt nur allein gegen Bots.

## Entwickeln

```bash
npm install
```

```bash
npm run dev
```

Danach http://localhost:5173 öffnen. `npm run spiel` baut den Ordner `spiel/` für die Starter, `npm run datei` die Einzeldatei. Nach Änderungen an Karte oder Bauten zuerst `node tools/world/bake_ao.mjs`, dann `npm run nav`.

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
