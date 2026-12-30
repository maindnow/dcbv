// Beispiel-Mod: Skripte bekommen eine api mit data, THREE, audio, game, scene und on(ereignis, funktion).
// Ereignisse: round (neue Runde), spawn (Spieler steigt ein), update (jedes Bild, Sekunden), end (Sieger)
export default (api) => {
  api.on('round', (game) => { game.tickets.kestrel = game.tickets.garde = 120; });
};
