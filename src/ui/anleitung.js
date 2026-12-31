// Eine Anleitung für alle Orte: Menü im Spiel, README.md und ANLEITUNG.txt im ZIP. Nur hier ändern, dann `npm run zip`.
export const ZIP = 'DesertConvoy.zip', ZIP_ADRESSE = `https://github.com/maindnow/dcbv/raw/download/${ZIP}`;
export const START = [
  ['Allein spielen', [
    `${ZIP} herunterladen und entpacken.`,
    '«DesertConvoy.html» doppelklicken. Am besten läuft das Spiel in Chrome: Öffnet sich ein anderer Browser, klick mit rechts auf die Datei und wähl unter «Öffnen mit» Google Chrome.',
    'Kurz warten und «Sofort spielen» klicken. Beim ersten Start misst das Spiel deinen Computer und wählt die Grafikstufe.',
  ]],
  ['Mit Freunden spielen', [
    'Eine Person startet das Spiel für alle: Doppelklick auf «Start-Mac.command» oder «Start-Windows.bat», auf Linux «start-linux.sh». Fehlt Node.js auf dem Computer, lädt der Starter es einmal aus dem Internet (rund 50 MB).',
    'Im Spiel «Mit Freunden im selben Netz» wählen und die Runde eröffnen.',
    'Die angezeigte Adresse weitergeben. Die anderen sind im selben WLAN, öffnen sie im Browser und treten bei. Sie brauchen keinen Download. Bis zu 8 Leute spielen mit.',
  ]],
];
export const HILFE = ['Wenn etwas klemmt', [
  'Mac sperrt den Starter: Systemeinstellungen öffnen, «Datenschutz & Sicherheit», ganz unten «Dennoch öffnen».',
  'Windows warnt vor dem Starter: «Weitere Informationen» und «Trotzdem ausführen» klicken. Fragt die Firewall nach, private Netzwerke erlauben.',
  'Das Spiel ruckelt: unter «Einstellungen» die Grafikstufe «Niedrig» wählen.',
]];
export const ZIEL = ['So gewinnst du', [
  'Nimm Flaggen ein: Bleib im Kreis stehen, bis sie deinem Team gehört. Zu mehreren geht es schneller.',
  'Hält dein Team mehr Flaggen, verliert der Gegner laufend Tickets. Wer zuerst bei null ist, verliert.',
  'Steig ein: Freie Fahrzeuge sind markiert. Geh hin und drück E. Oder wähl das Fahrzeug direkt vor dem Einsatz.',
  'Nach einem Abschuss wählst du Klasse und Ort neu.',
]];
const liste = L => L.map((t, i) => `${i + 1}. ${t}`), punkte = L => L.map(t => `- ${t}`);
export const alsMarkdown = () => [`**[${ZIP} herunterladen](${ZIP_ADRESSE})**`, '', ...START.flatMap(([t, L]) => [`### ${t}`, '', ...liste(L), '']), `### ${HILFE[0]}`, '', ...punkte(HILFE[1]), '', `### ${ZIEL[0]}`, '', ...punkte(ZIEL[1])].join('\n');
export const alsText = tasten => ['DESERT CONVOY: BROKEN VALLEY', '', ...START.flatMap(([t, L]) => [t.toUpperCase(), ...liste(L), '']), HILFE[0].toUpperCase(), ...punkte(HILFE[1]), '', ZIEL[0].toUpperCase(), ...punkte(ZIEL[1]), '', ...tasten.flatMap(([t, L]) => [`STEUERUNG: ${t.toUpperCase()}`, ...L.map(([k, w]) => `${k.padEnd(30)}${w}`), '']), 'Ein Spiel von maind, https://maind.ch', ''].join('\r\n');
