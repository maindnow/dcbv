# Desert Convoy: Broken Valley (DCBV)

Browser-Shooter auf einer Wüstenkarte von 1 km²: zwei Teams, fünf Flaggen, Bots, Buggy, Panzer und zwei Helikopter. Eigenständiges Spiel mit eigenen Namen, Modellen, Tönen und eigener Musik.

## Starten

Node 22 oder neuer.

```bash
npm install
```

```bash
npm run dev
```

Danach http://localhost:5173 öffnen. Das Spiel nutzt WebGPU und wechselt selbst auf WebGL2, wenn der Browser WebGPU nicht anbietet.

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
