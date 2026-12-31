# DCBV: Architekturvertrag

**Desert Convoy: Broken Valley** ist ein eigenständiges Spiel. Namen, Fraktionen, Map, Modelle, Logos, Texte und Musik sind eigene Entwürfe.
Regel für alle: keine Nachbauten aus bestehenden Spielen, keine echten Marken, keine bekannten Melodien. Genre-Mechaniken (Flaggenpunkte, Tickets, Fahrzeugradio, Lastenheli) sind frei.

## Welt
- Einheit Meter. three.js: +X rechts, +Y oben, **-Z vorne**. Blender: +Y vorne, +X rechts, +Z oben (Export dreht automatisch).
- Fraktionen: `kestrel` (Kestrel-Koalition, sandfarben, HUD-Blau `#5fb4ff`), `garde` (Meridian-Garde, olivgrau, HUD-Orange `#ff8a3c`).
- Map: `Broken Valley`, 1024 x 1024 m. Flaggen: A Oase, B Dorf Naruun, C Pumpstation, D Radarhügel, E Wadi-Brücke.

## Modelle (GLB in `public/assets/models/`)
Erzeugt mit `tools/blender/<name>.py`, nutzt `tools/blender/dcbv_lib.py`.
Python: `/home/user/.venv-bpy/bin/python`. Ablauf: bauen, `merge_by_parent()`, `bake_masks()`, `preview(...)`, `export(...)`.
Materialnamen sind fix, siehe `PREVIEW` in der Bibliothek. Farbe, Lack, Abrieb und Staub macht das Spiel im Shader.
Knotennamen sind Schnittstelle: genau so schreiben. Nur Drehpunkt-Knoten erzeugen, die sich bewegen (jeder kostet Draw-Calls).

### Fahrzeuge (Ursprung: Bodenmitte)
| Datei | Entwurf | Knoten |
|---|---|---|
| `skarab.glb` | offener 4x4-Wüstenbuggy, ca. 4.2 x 2.1 x 2.0 m, Rohrrahmen, Lafette hinten, max. 45k Dreiecke | `body`, `wheel_FL/FR/RL/RR`, `steering`, `turret_yaw` > `turret_pitch` > `muzzle`, `seat_driver`, `seat_gunner`, `seat_pass`, `cam_driver`, `cam_gunner`, `radio`, `exhaust`, `hook`, `light_L/R` |
| `dogge.glb` | leichter Kettenpanzer, ca. 6.4 x 3.2 x 2.6 m, max. 60k | `body`, `track_L/R` (Material `track`), `wheels_L_0..5`, `wheels_R_0..5` (nur grosse Laufrollen), `turret_yaw` > `turret_pitch` > `muzzle`, `muzzle_coax`, `seat_driver`, `seat_gunner`, `cam_driver`, `cam_gunner`, `radio`, `exhaust`, `hook`, `light_L/R` |
| `reiher.glb` | Transportheli, Rumpf ca. 13 m, offene Seitentüren, 2 Tür-MGs, max. 60k | `body`, `rotor_main`, `rotor_tail`, `gunL_yaw` > `gunL_pitch` > `muzzleL`, `gunR_...`, `seat_driver` (Pilot), `seat_gunL/R`, `seat_pass0..1`, `cam_driver`, `cam_gunL/R`, `radio`, `hook` (Lasthaken unten), `exhaust` |
| `hornisse.glb` | schlanker Tandem-Kampfheli, Rumpf ca. 12 m, max. 60k | `body`, `rotor_main`, `rotor_tail`, `turret_yaw` > `turret_pitch` > `muzzle` (Bugkanone), `rocket_L/R`, `seat_driver`, `seat_gunner`, `cam_driver`, `cam_gunner`, `radio`, `hook`, `exhaust` |

Sitz-Knoten: Hüftpunkt der sitzenden Figur. `cam_*`: Augenpunkt, freie Sicht nach vorne. Innenraum sichtbar ausmodelliert (Instrumente, Sitze, Knüppel).

### Waffen (Ursprung: Griff, Lauf entlang vorne) und Zubehör
Fiktive Entwürfe mit eigener Silhouette, je max. 25k Dreiecke. Detail zählt: man sieht sie gross im Bild.
| Datei | Entwurf |
|---|---|
| `w_sperling.glb` | Pistole P9 Sperling, Kunststoffrahmen |
| `w_basalt.glb` | schwerer Revolver R44 Basalt |
| `w_falke.glb` | Sturmgewehr AR-20 Falke |
| `w_amboss.glb` | leichtes MG LMG-7 Amboss mit Kastenmagazin und Zweibein |
| `w_lanze.glb` | Präzisionsgewehr SR-12 Lanze, Repetierer |
| `w_brecher.glb` | Kampfflinte SG-8 Brecher |
| `w_donner.glb` | Schulterrohr RL-3 Donner (Pionier-Gerät) |
| `g_splitter.glb`, `g_medpack.glb`, `g_brenner.glb` | Granate, Sanitätstasche, Schweissbrenner |
| `a_reflex.glb`, `a_scope4.glb`, `a_scope8.glb`, `a_suppressor.glb`, `a_foregrip.glb`, `a_laser.glb` | Zubehör, Ursprung = Montagepunkt, Zielfernrohre mit `lens`-Scheibe und Knoten `aim` |
| `fp_arms.glb` | Handschuhhände mit Unterarmen: `arm_R` und `arm_L`, Ursprung = Handfläche am Griff |

Knoten je Waffe: `body`, `bolt` (Verschluss/Schlitten/Trommel), `mag`, `muzzle`, `eject`, `rail_top`, `rail_bottom`, `rail_side`, `aim` (Augenpunkt über Kimme und Korn), `grip_R`, `grip_L`.

### Soldat
`soldat.glb`: ein Skelett (max. 24 Knochen), max. 14k Dreiecke, zwei Kopf-Varianten als eigene Meshes `kopf_helm`, `kopf_tuch`, Rest `koerper`. Knochen `hand_R` hält die Waffe (Knoten `waffe`), `kopf`, `brust` für Zielneigung.
Animationen (30 fps, loop wo sinnvoll): `idle`, `walk`, `run`, `sprint`, `strafe_L`, `strafe_R`, `back`, `crouch`, `crouch_walk`, `reload`, `throw`, `sit`, `swim`, `fall`, `death_1`, `death_2`. Oberkörper im Anschlag, Gewehr beidhändig.

## Audio: `src/audio/audio.js`
```js
export class AudioEngine {
  async init(baseUrl)                 // nach Klick; lädt manifest.json, Rest bei Bedarf
  setListener(pos, fwd, up, vel)      // {x,y,z}, jeden Frame
  play(name, {pos, vol=1, rate=1, bus='sfx', ref=8, max=900})  // Einmal-Sound, 3D wenn pos; Distanz-Tiefpass, Schallverzögerung, zufällige Varianten
  loop(name, {pos, vol, rate, bus, ref, max}) // -> {set({pos,vol,rate,vel}), stop(fade)}
  playMusic(trackId, {bus='music', fade}); stopMusic(fade); nextTrack(); // Radio
  radio(pos, on)                      // Radiomusik als 3D-Quelle für Aussenstehende
  setVolume(bus, v)                   // master|sfx|music|ui|voice
  duck(amount, seconds)               // nach Explosion: dumpf + Pfeifton
}
```

## HUD und Menüs: `src/ui/hud.js`
Reines HTML/CSS/Canvas über der 3D-Fläche, keine Bibliothek. Sprache Deutsch (Schweizer Schreibweise, ss statt ß).
```js
export class UI {
  constructor(root, data, hooks)
  // data = {weapons, vehicles, classes, attachments, map, music}  (JSON aus mods/base)
  // hooks = {onStart(opts), onDeploy({team,classId,loadout,spawnId}), onResume(), onQuit(), onSetting(key,value), onUiSound(name)}
  setScreen('loading'|'menu'|'deploy'|'game'|'pause'|'end'); setLoading(0..1, text)
  update(state)          // jeden Frame, darf nichts allozieren was vermeidbar ist
  hitmarker(kind)        // 'hit'|'kill'|'head'|'vehicle'
  damageFrom(angleRad, amount); killfeed({killer,killerTeam,weapon,victim,victimTeam}); toast(text, kind); score(text, points)
  touch                  // {enabled, move:{x,y}, look:{dx,dy}, buttons:{fire,aim,jump,reload,use,swap,...}}  Touch-Steuerung fürs Handy
}
```
`state`: `{hp, stamina, team, classId, weapon:{id,name,ammo,reserve,mode,reload(0..1),heat}, slots:[ids], active, grenades, gadget, spread(px), ads(0..1), scope:null|'scope4'|'scope8', stance, heading(rad), pos:{x,z}, tickets:{kestrel,garde}, time, flags:[{id,name,letter,x,z,owner,progress(-1..1),contested,sx,sy,dist,visible}], units:[{x,z,team,kind,heading,me,squad}], vehicle:null|{id,name,seat,hp,speedKmh,altitude,throttle,pitch,roll,weapon,ammo,reload,lock,hasHook,hookState,seats:[bool]}, radio:null|{track,artist}, prompt:null|text, fps, ping, players:[{name,team,k,d,score,alive}], respawnIn, spawns:[{id,name,x,z,team,ok}], underFire(0..1)}`

## Modding
Alles Spielbare steht als JSON in `public/mods/base/`. Ein Mod ist ein Ordner `public/mods/<name>/` mit gleichnamigen JSON-Dateien, die nur Abweichungen enthalten, und optional `main.js` mit `export default (api) => {}`. Laden per `?mod=<name>`, mehrere mit Komma.

`mod.json` ist freiwillig: `name`, `files` (welche JSON-Dateien geladen werden) und `main` (Skript). Ohne `mod.json` probiert das Spiel alle bekannten Dateien und `main.js`. Das Menü zeigt unten, welche Mods aktiv sind. Vorlage: `public/mods/beispiel/`.

`api`: `data`, `THREE`, `audio`, `game`, `scene`, `on(ereignis, funktion)`. Ereignisse: `round`, `spawn`, `update`, `end`.


## Physik, Zerstörung, Wege
- `src/world/kollision.js`: Kollision der ganzen Karte ohne Bild (Bauten, Felsen, Streugut). Spiel, Wegnetz-Bau und Tests benutzen dieselbe Funktion.
- `src/engine/physics.js`: eigene Physik für Figuren, Fahrzeuge und Schüsse (Höhenfeld, Quader, Voxelkörper über `vox`). Quader mit `dyn` sind lose Requisiten: Fahrzeugfedern und Wegnetz beachten sie nicht.
- `src/engine/voxel.js`: Distanzfelder in 16er-Blöcken, Surface Nets, `Zerstoerung.spreng(e)` mit `e = {x,y,z,r,art}`. Lehmquader (`plaster`, `stucco`, `blocks`, bis 0.9 m dick, ohne `fest: true`) werden beim ersten Treffer zum Voxelkörper. Das Ergebnis hängt nur von der Menge der Ereignisse ab, nicht von der Reihenfolge.
- `src/world/felsen.js`: neun Felsformationen (Tor, Naturbrücke, Pilzfelsen, Abri, Höhle, Fensterrippe).
- `src/engine/jolt.js`, `truemmer.js`, `ragdoll.js`: Jolt-Welt, Trümmer, Requisiten, abgesprengte Teile, Gefallene. Ohne WASM läuft alles weiter, nur ohne diese Körper.
- `src/game/nav.js`: Detour-Netze für Fussgänger und Fahrzeuge, Rastersuche als Rückfall. **Nach jeder Änderung an Karte, Bauten, Streugut oder Höhenbild `npm run nav` ausführen** (etwa 15 s).
- Mehrspieler: Gastgeber meldet `hooks.onSpreng(e)` genau einmal je Sprengung, Gäste rufen `W.spreng(e)` (still nachholen: `W.spreng(e, true)` über `W.sprengLog`). `W.heil()` stellt alles zurück.
- Schalter: `?aus=voxel`, `jolt`, `recast`, `ragdoll`. Nach einem Paketwechsel `npm run wasm`.

## Gelände
- `tools/world/boden.py` (Bodentexturen) und `tools/world/bake.mjs` (Höhe, Masken, Feinnormalen, Umland; braucht python3 mit Pillow). Danach immer `tools/world/bake_ao.mjs` und abgeleitete Dateien (Wegnetz) neu backen.
- `W.terrain.userData`: `krater(x, z, radius, tiefe)` ändert `ph.H`, Höhentextur und Brandkarte und liefert den Bereich `{x0,z0,x1,z1}`; `heil()` setzt alles zurück; `hoeren.push(f)` meldet Änderungen.
- Prüfschalter: `?aus=clipmap`, `?aus=splatting`, `?aus=clutter`, `?aus=rauschen`. Bilder ohne Spiel: `tools/shots/boden.cjs` mit `dev.html`.

## Mehrspieler im lokalen Netz: `server/`, `src/net/`
`node server/server.mjs` liefert `spiel/` und `public/` aus und leitet unter `/netz` (WebSocket) weiter. Kein Internetdienst, keine Konten, nur Node-Bordmittel. Schalter: `--port 8080` (weicht auf den nächsten freien aus), `--kein-browser`, `--nur-lokal`.
- **Gastgeber** (`gastgeber.js`): Der Browser des ersten Spielers rechnet die ganze Runde (`Game`). Ein Arbeiter gibt den Takt, wenn der Reiter im Hintergrund ist. 20 Zustände je Sekunde als Unterschied zum letzten (TCP hält die Reihenfolge, darum braucht es keine Bestätigung).
- **Mitspieler** (`gast.js`): `Gast extends Game`, gleiche Schnittstelle für `Client` und HUD, `g.gast === true`. Eigene Figur in festen Schritten zu 1/60 s, der Gastgeber rechnet dieselben Schritte nach; eigenes Fahrzeug mit derselben `Vehicle`-Klasse, Korrektur gegen den eigenen Verlauf zur selben Schrittnummer. Alles andere läuft 100 ms versetzt.
- **Schüsse** fliegen beim Schützen sofort (nur Anzeige), der Gastgeber prüft sie und rechnet Ziele um bis zu 200 ms zurück (`frueher`).
- **Figuren**: `u.isMe` nur für den Menschen an diesem Browser, `u.bot === false` für jeden Menschen, `u.fern` = Platznummer eines Mitspielers (nur beim Gastgeber), `u.draht` = Rückmeldungen an ihn. Meldungen immer über `game.fuer(u)?.toast(…)`, nie über `isMe`.
- **Abschnitte**: Einstieg, Sitzwechsel, Tod und Einsatz erhöhen `epoche`; Eingaben aus einem alten Abschnitt verfallen.
- Beim Ändern des Paketformats (`paket.js`) `PROTOKOLL` in `server/raum.mjs` und `src/net/netz.js` erhöhen.
- Prüfen: `node --test tests/netz-*.test.js` (Leitung mit 80 ms im selben Prozess), `ORDNER=<gebautes Spiel> VERZUG=80 node tests/browser/netz.cjs` (zwei Browserseiten). `?netzverzug=80` bremst eine Seite künstlich.
