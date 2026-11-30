# Press11 - Stuttgart Edition

Fiktives Spaß-Spiel für Erwachsene (**ab 18**). Öffentliches Repo, spielbar unter [GitHub Pages](https://topsentopsen.github.io/press11-saufi-saufi/).

Samstag, 08:00, Stuttgart im Kessel. Du bist Tobi und willst bis Sonntag 04:00 nicht nur durchhalten, sondern noch stehen. Zu jeder Mittrunde musst Du am Stammtisch sein, dazwischen isst Du, holst Wasser und mogelst Dich durch. Das Licht wandert von grün-sonnig bis tiefschwarz mit leuchtenden Fenstern und Neon. Reines JavaScript, Canvas, alles per Code gezeichnet, kein Build, nichts zu installieren.

## Neu in v38

Umsetzung der Spieldesign-Reviews (Claude Opus und Grok Unhinged), alle 13 freigegebenen Punkte:

- **Mittrunden mit Stuttgart-Titeln und eigenem Ausruf:** Weckle-Runde, Besen-Viertele, Bierdeckel-Gericht, Tischrede, Theo-Runde, Kehraus.
- **Runde 3 – Bierdeckel-Gericht:** Am Stammtisch kannst du Stöckle einmal zum Duell fordern. Drei saubere Flips in 14 s schieben ein Pils zu ihm, verloren bekommst du eins dazu.
- **Runde 6 – Kehraus:** Die Gläser hängen von der Teamstimmung ab (Team 5: 3 Kurze, Team 2–4: 3 Kurze + 1 Pils, darunter 4 Kurze). Tauschen geht nicht („Beim Kehraus wird ned beschissen“). Dafür gibt es einmal den Roulette-Kurzer: drei Gläser, eins ist Feinstaub-Wasser.
- **Press11-Taufe:** Aufnahmen sind bis zum Kehraus nur vorgemerkt, die Taufe läuft erst nach dem Finale. Ist Probst noch nicht so weit, gibt es die Anwärter-Pointe.
- **Bierdeckel-Flip:** Ein Fehldruck kostet einen Deckel und sperrt kurz, jeder Treffer hebt die Schwelle und macht den Balken schneller. Dauerdrücken gewinnt nicht mehr.
- **Reaktions-Prost:** Ein Fehlstart kostet einen Punkt und schiebt den nächsten Ruf nach hinten.
- **Team-Bonus aus Minispielen** gibt es nur noch einmal pro Ort.
- **Pöbelei:** Bei jedem Fehlversuch im Minispiel sagt ein anwesender Kumpel etwas Freches (nie Tobi, höchstens alle 2,5 s).
- **Echte Spiele statt Aliase und Platzhalter:** Dampfhammer (Tisch-Trommel), Sinnlos saufen (Chaos-Medley), Press11-Deck (Kings), Schlossgarten-Flunky, das 7-Minuten-Pils (Zapfhahn-Rhythmus) und die Beichte im Besen (Wahrheit oder Kurzer). Code in `js/trinkspiele.js`.
- **Pannen:** fünf neue Stuttgart-Pannen; in Vorwarnung und Frist einer Mittrunde kommen passende Pannen doppelt so oft. „Glas verwechselt“ während der Runde spart ein Glas ohne Risiko.
- **Ton:** neue Treffer-, Fehler- und Roulette-Klänge, gedrosselte Effekte gegen Klangbrei, die Musik duckt sich unter Rundenglocke und Taufe.

## Neu in v37

- Rund um die Stadtkarte liegt ein gesperrter Rand, 38 Kacheln breit. An der Innenkante steht eine Mauer, der Rest des Streifens ist ebenfalls nicht begehbar. Die Figur läuft an der Mauer entlang, statt in der Ecke festzuhängen. Die Kamera kann bis in den Streifen mitwandern, deshalb bleibt die Figur auch am Kartenrand in der Mitte. Spawn und Fundsachen bleiben in der Stadt.

## Neu in v36

- Im Stadtbild liegen extra versteckte Sachen: Bierkästen, Schnapsflaschen und Joints. Kein Pfeil darüber. Wer drankommt, sieht das bekannte Popup, hebt sie mit E auf und hört den Bing. Bier und Schnaps wirken wie das jeweilige Getränk, der Joint bleibt das Spiel-Item (nächster Effekt doppelt, danach kurz schwammig).
- Die Parkgruppe gibt den Joint jetzt wirklich ab, wenn man mit ihr redet. Vorher stand nur der Text „Joint erhalten“ da.
- Zusätzlich liegen ein paar Joints irgendwo auf der Straße. Gleicher Seed, gleiche Stellen.
- Die Apotheke am Kessel ist ein weiteres Haus, betretbar wie die anderen. Drinnen gibt der Apotheker eine Tüte auf Rezept: kurzer Dialog, das bekannte Popup und der Bing. Sie steht in der gemeinsamen Innenraum-Liste und bekommt damit denselben Innenzoom: weiter raus, kleinere Sprechblasen, Zoomfahrt beim Rein- und Rausgehen.

## Neu in v35

- Sprechblasen bleiben länger stehen: mindestens 7 Sekunden, dazu 60 ms je Zeichen, höchstens 10 Sekunden. Der Shuffle-Bag und das Ausweichen vor Knöpfen bleiben. Es liegen weiter höchstens zwei Zufallsblasen gleichzeitig, und sie überlappen sich nicht.
- In der Stadt laufen mehr Kinder, zwei Jogger, ein Paar, ein älterer Mann und eine Botin. Keine Autos. Etwa 40 Prozent mehr Stadtleben, ohne extra Zufall.
- Die Boombox mit den schwebenden Noten ist weg. Die Jukebox in der Kneipe bleibt und öffnet weiter die Playlist.

## Neu in v34

- Über Jule, Samir und Nico im Südpark steigen kleine Rauchwölkchen auf. Sie sind weich, halb durchsichtig, ziehen nach oben und verblassen. Es bleiben vier Puffs, ohne extra Zufall, damit es auf dem Handy billig bleibt.
- Wer an die Gruppe herankommt, sieht das Aktionspopup „Joint erhalten“, im selben Stil wie der andere Aktionshinweis. Der Pfeil und der E-Spruch bleiben. Knöpfe und Rucksack bleiben, wo sie sind.
- Die Rundenleiste ist kürzer und flacher und sitzt direkt unter der Uhr. Die Uhr nennt den Tag ausgeschrieben, „Samstag“ oder „Sonntag“.
- Nach einer gelungenen Aktion (Bier, Joint, Prost, Minispiel und weitere) gibt es einen kurzen Bing. Stumm bleibt still.

## Neu in v33

- Der schwebende Hinweis „E: …“ über der Welt ist weg. Der Aktionsknopf bleibt, im Leerlauf als Hand.
- Die Crew-Leiste sitzt ganz unten. Wasser und Hand sind gleich groß, auf einer Grundlinie, mit Abstand darüber. Die Safe-Area zieht weiter der Body ab.
- Sprechblasen werden nach dem HUD gezeichnet und weichen neben Knöpfe, Zoom, Stick und Crew aus.
- Jeder Aktionspunkt hat einen wippenden Pfeil nach unten. Die Gruppe im Südpark (Jule, Samir, Nico) ist neu anquatschbar.

## Neu in v32

- Ab 3,0 Promille kotzt eine Figur, zusätzlich zum Einschlafen: vornüber, Sprechblase, ein Fleck am Boden, der liegen bleibt und verblasst.
- Eine Boombox mit tanzenden Noten zeigt, wer gerade auflegt. An der Jukebox oder an der Disko-Bar ist das der NPC dort, sonst die Spielfigur. Name und Figur sind sichtbar. Musik aus, Boombox aus.
- In der Stadt werfen laufende Figuren versetzt die Hände hoch. Kein Extra-Objekt und kein zusätzlicher Zufall, damit das Handy ruhig bleibt.
- Sprechblasen kommen aus einem Shuffle-Bag: jede Zeile einmal, dann neu gemischt, ohne Naht-Wiederholung. Der Spiel-Zufall bleibt bei zwei Zügen pro Spruch.
- Reaktions-Prost: ein Treffer bleibt ein Treffer und zeigt den Ortsruf. Ein Druck vor dem Fenster ist ein Fehlstart und zählt nicht. Der Druck im Frame, in dem das Fenster aufgeht, zählt.
- Im Reaktions-Prost steht in drei von zehn Fenstern PROBST! statt dem Ruf. Wer dann drückt, verliert einen Punkt: „Des war dr Probst, ned s'Prost!“ Solange Probst in der Hecke steckt, gilt der Tausch ohne ihn, mit dem Hinweis, jetzt für die Gruppe zu tauschen.
- Mäxle ist ein Würfelspiel mit zwei Würfeln. Rang: 31 bis 65, dann Pasch 11 bis 66, dann Mäxle 21. Menü: ansagen, bluffen, anzweifeln. Wer beim Aufdecken falschliegt, trinkt. Wer Mäxle würfelt, lässt alle trinken. Siebold blufft nie, Himmelsbach immer, Probst sagt Mäxle und guckt auf den Boden. Dampfhammer und Sinnlos bleiben Gag-Aliase.
- Auf dem Handy (Touch, grober Zeiger oder Telefon-Format) liegen E und Wasser als großer Daumenbogen unten rechts. Das Rundenbanner geht über die volle Breite, unter den Knöpfen oben. Desktop bleibt, wie er war.

## Neu in v30

- Handy hochkant: die Uhr rechnet mit den echten Knöpfen oben. Im Spiel sind das zwei, Ton und Menü. Ton öffnet Musik, Effekte und die Scooter-Playlist. Das Menü hat Info, die Version und das Playlist-Fenster. Auf dem iPhone gibt es keinen toten Vollbild-Knopf, dafür den Hinweis „Zum Home-Bildschirm“. Die Auswahl behält ihre fünf Knöpfe.
- Die Promille-Karte zeigt nur noch Krug und Herzen. Unten ein Crew-Streifen mit Krügen für die Stimmung und Köpfen ab 16 px. Wasser heißt „Wasser“, im Leerlauf zeigt der Aktionsknopf eine Hand. Zoom ist eine schmale Pille links, der Stick ein blasser Kreis, solange niemand zieht. Die Versionskapsel ist aus der Daumenzone. Im Spiel ist der Neon-Rahmen aus.

## Neu in v29

- Handy hochkant: die Welt füllt den Rahmen. Kein dunkles Bedienfeld darunter. Uhr und Rundenbanner sitzen oben, die Version unten rechts. E und Trinken liegen als Paar auf der Welt, F und Item darüber. Zoom steht links, nicht über der Jukebox in Sophies Brauhaus. Die Auswahl behält ihre Leiste. Die Höhenformel bleibt.
- Trinken ist 80×80 px und zeigt das Wort. Aktionsmenüs, Playlist und Hinweise liegen über dem Spielfeld. Die Charakterauswahl bleibt.
- Teamstimmung 0 heißt „Feierabend“: „Die Truppe ist ohne dich weitergezogen.“ Wer früher geht, steht als Karte „ist heim“ da, mit Restzahl. Bei Stimmung 1 kommt eine Warnung. Press F: das Meme bleibt oben, die untere Hälfte ist die Tippfläche. Unten eine Teamleiste mit Köpfen.

## Neu in v28

- Autos sind weg. Die waren zu klein. Frau Hilde, die Jugend im Südpark, die Kinder, die Hunde, die Vögel und die Fahrräder bleiben. Ute geht den Halbhöhenweg, ein Rad fährt den Südweg, ein Vogel mehr kreist über dem Bach. Alles etwas flotter.
- Handy hochkant ist näher: `WELT_FLAECHE_HOCH` 1.0. Das linke HUD skaliert mit 0.96 (vorher etwa 0.74). Aktion, Wasser und Stick im Spiel sind etwa 30 % größer. Die Leiste oben bleibt 44 px, sonst schneidet sie das HUD. Die Safe-Area sitzt nur noch am Body, nicht noch einmal an Stick und Knöpfen.
- Rechts am Rand: Plus und Minus zoomen die Welt in Stufen von 0.75 bis 1.45, Start ist 1. Die Stufe bleibt auf dem Gerät. Die Auswahl bleibt, wie sie war.

## Neu in v27

- Siebolds Mäxle, Dampfhammer und Sinnlos saufen bleiben als Gag. Titel und Menü sagen „Gag-Alias, eigentlich dasselbe“. Dieselbe Mechanik, kein stiller Fake-Name.
- Disko Shot-Train an der Bar: zwei Kurze in fünf Sekunden. Läuft die Zwei-Kurze-Runde, steht derselbe Zug auch am Stammtisch.
- Der PROST-Ruf hängt am Ort. Jaz, Sophie, Untergrund und Maultäschle haben eigenen Text und eigenen Ton.
- Maßkrugstemmen: erst stemmen, dann E gedrückt halten. Das Fenster ist enger. Ein Tipp hebt den Krug nicht.

## Neu in v26

- Die Stadt bewegt sich: Frau Hilde, Jugendliche im Südpark, spielende Kinder, Hunde, Vögel, Autos und Fahrräder. Sie trinken nicht mit und ziehen kein Spiel-Zufall.
- Himmelsbachs Startkarte sagt „alter Hase“. Er bleibt Motivator und kommt weiter ab 14:00. Keine neue Figur Michael.
- Nachts (Uhrphase Nacht und Tiefe Nacht) kann Probst ohne Hose in einer Hecke stecken, während Himmelsbach filmt. Tagsüber passiert das nicht. Gleicher Seed, gleicher Ablauf, ohne das übrige Zufallsrad zu drehen.
- Charakterauswahl: eigener Hardstyle-Loop im WebAudio-Synth (168 BPM, Kick, Sidechain, Super-Saw). Kein Scooter-MP3. Beim Start übernimmt die normale Spielmusik. Ton und Musik an/aus gelten auch dort.
- Feedback-Seite: Feedback, neue Idee oder Sprachnachricht (nur Transkript, browserabhängig). Absenden braucht kein GitHub-Konto, sobald der Eingang eingerichtet ist. Details im Bau-Bericht v26.

## Neu in v25

- Eigene Feedback-Seite, nicht im Spiel: [press11-saufi-saufi/feedback/](https://topsentopsen.github.io/press11-saufi-saufi/feedback/). Name optional, Text Pflicht. Absenden öffnet einen vorausgefüllten GitHub-Issue-Entwurf. Ein Klick auf GitHub erstellt das Issue. Kein Schlüssel im Repo.
- Schwinki-Startkarte: Schwäche „keine Schwäche“. Nachschub und Heimgeh-Zeit bleiben.
- Tobi-Startkarte, Plus-Zeile: „Elon-Sprüche, neu dabei“. Die Rolle bleibt „Tesla-Tobi, Elon-Fanboy“.
- Die wählbare Karte (id `raphael`, bisher Raphi/Raphael) heißt sichtbar Probst. Die andere Figur mit id `probst` heißt ebenfalls Probst und ist nicht wählbar.

## Neu in v24

- Teilen zeigt das PRESSELF-Wappen: `assets/og-presself.png`.

## Neu in v23

- Titel: Press11 - Stuttgart Edition.

## Neu in v22

- Namensschild über Raphael entfernt.
- Sprechblasen bleiben 4,5 Sekunden.
- Zeise ist Legendäres Gründungsmitglied. Vernünftig, geht früher heim.

## Neu in v21

- Mehr Stadt, weniger Wiese: Gehwege, Asphalt, Häuserblöcke und mehr Laternen. Südpark, Südhain, Rebenhang und Motocross-Park bleiben grün.
- Stadtvolk: der Wirt in Sophies Brauhaus, Kalle vom Bänkle am Markt und die Rezeptionistin im Jaz. Antippen oder E zum Quatschen.
- Alle Orte bleiben, wo sie waren. Truppe, Sprüche und Musik unverändert.

## Neu in v20

- Schwinki hat keine Schwäche: Nachschub bleibt, er geht nicht früher heim und wird nach 01:00 nicht langsamer.
- Zeise ist der Vernünftige, Legendäres Gründungsmitglied. Er geht früher nach Hause; spielt man ihn, werden die Beine nach 01:00 schwer.
- Tobi redet nur über Elon. Bundschuh und Tobi nutzen keine Scooter-Sprechblasen.
- Siebold schlägt als Game Master Mäxle, Dampfhammer und Sinnlos saufen vor (Hinweis, Blase, Tresen-Menü).
- Raphi-Gag nur noch als Anwärter-Neckerei: noch kein Press11, mehr Gas. „Raphael“ nur in dieser Neckerei.
- Auf dem Handy (Hochformat) ist die Welt näher: `WELT_FLAECHE_HOCH` 1.5. Quer bleibt 4.0.

## Neu in v19

- Tanzen wertet den Takt, den die Musik gerade spielt (96–150 BPM, Boost 172), nicht mehr fest 150. Die Tanzfläche pulst im selben Takt.
- In der Disko steigt Tempo und Intensität mit der Uhr weiter, wie an den anderen Orten. Die volle Disko-Schicht bleibt.
- Karten wirken im Spiel: Schwinki hat Nachschub und geht früher, Raphi gibt bis 12 Uhr zu viel Gas, Siebold initiiert Trinkspiele an der Bar, Bundschuh behält den Überblick (Pfeil zur nächsten Runde) und schickt ab 02:00 Freunde ohne Leben nach Hause.
- Kürzere Startkarten (Bundschuh, Motivatoren, Raphi). „nächste“ statt „naechste“.

## Neu in v18

- Zufällige NPC-Sprechblasen sind jetzt kurze Scooter-Titel und Rufe ("Hyper Hyper!", "How much is the fish?", "Nessaja!" und mehr), keine erfundenen Sprüche mehr.
- Bei hohem Pegel wird weiter gelallt.
- Raphi-Gag, freche Sprüche, Elon, S21, Motivatoren, Schilder und Funktionstexte bleiben unverändert.

## Neu in v17

- Neun Startkarten: Zeise ist neu dabei (Brille, orange Shirt, stößt als Freund um 16:00 dazu).
- Umbenennungen: Raphi, Bundschuh, Siebold, Schwinki.
- Startseite zeigt neun Karten in Hoch (2 × 5) und Quer (3 × 3).

## Neu in v16

- Spielerauswahl mit acht Startkarten (Portrait, Rolle, Plus, Minus); Tastatur und Tippen.
- Himmelsbach ersetzt Rudi; Motivatoren stupsen zur nächsten Runde.
- Motocross-Finale um 18:30 an der Tribüne (Hinweise, Belohnung) und Bierkästen im Park.

## Neu in v15

- Tobi trägt Tesla-Rot mit stilisiertem T und murmelt ab und zu Elon-Sprüche (Stadt, Tribüne, S21, Kneipe).
- Alle Figuren männlich: Ritzi mit kurzen Haaren, Stimme angepasst.
- An jeder Bank steht ein Bierkasten: E trinkt Pils mit Abklingzeit, Tippen führt hin.

## Neu in v14

- Freunde stecken nicht mehr in Bänken: NPC-Wege ohne Ecken abschneiden, Stuck-Teleport, eigene Standplätze.
- Spieler-Stuck-Erkennung: nach 1,5 s in der Enge wieder frei.
- Motocross mit vier Fahrern (reine Formel), Überholen und Sprungbögen.
- Stuttgart-21-Baustelle mit Bauzaun, Kränen, Schild und Musk/Boring-Company-Sprüchen.
- Starship-Überflug ab 19:30 mit Countdown und Lift-off.
- Musik-Intensität steigt über den Tag (stückweise BPM, Lautstärke, Schichten, Filter-Cutoff; Distortion-Kick/Sidechain/Super-Saw).

## Neu in v13

- Versionsanzeige mittig oben (oder unten, wenn das HUD die Mitte belegt).
- Raphael pink mit Käppi und Glatze, Namensschild über dem Kopf. Ritzi jetzt lila.
- Sophies Brauhaus (ex Kneipe), Hotel Jaz.
- Motocross-Park mit Tribüne, Piste, Öffnungszeiten 12 bis 20 Uhr und Zuschauer-Bier.
- Zielmarker im Hochformat größer.

## Neu in v12

- Tippen oder Klicken auf einen Punkt der Karte: Die Figur läuft per Wegsuche (A*) dorthin, wie in Finca.
- Zielmarker am Boden. Ein neuer Tipp ersetzt das alte Ziel, rot mit X heißt nicht erreichbar. Tasten oder Joystick brechen den Tippweg ab. Der Joystick bleibt optional.
- Tipp auf Tresen, Jukebox, Stammtisch, Tür oder einen liegenden Kumpel: hinlaufen und die Aktion startet bei Ankunft. Ist das Ziel schon nah, sofort.
- Handy Fix: Taps im Spiel wurden nie ausgewertet (E.klicks blieb ungelesen) und die Joystick Zone schluckte Taps auf der linken Hälfte. Kurze Tipps in der Joystick Zone gehen jetzt an die Welt.

## Neu in v11

- **Musik aus:** Taste N, Knopf ♬ oben und Eintrag im Pausemenü; Effekte bleiben an, Zustand wird gespeichert.
- **MP3 Playlist:** eigene Titel in `music/` ablegen und in `music/playlist.js` eintragen; Reihenfolge MP3, dann YouTube, dann WebAudio.
- **Aktive Truppe:** beim Betreten schwärmt die Truppe aus; in Kneipe, Restaurant und Disko holt ein Freund spontan eine Runde (Mittrinken Team +1, Ablehnen Team −1).
- **Wecken mit Q repariert:** Reichweite 48 px statt 28 px (Freunde stehen 26 bis 53 px hinter Dir); Hinweis nur in Reichweite; Geweckte fallen nicht sofort wieder um.
- **Touch Kontextknöpfe:** Aktion, Wecken/Trinken und Boost/Tüte zeigen ihre Beschriftung und sind ausgegraut, wenn nichts geht.

## Neu in v10

- **HUD Hoch:** Uhr in der UI-Reserve (`UI_RESERVE_HOCH_TOUCH = 80`), Stapel Uhr→Banner→Hinweis→Dialog; kein Uhr-Panel mehr auf dem Hoteldach; „→ HIER“ nur als Marker wenn Ziel sichtbar.
- **Nachtschilder:** eine Quelle `schildHaupt` (Tag = Nacht, keine Doppelung); Blasen nach Fensterlichtern; Kneipen-Warteschlange unter „Feinstaub“.
- **Ende-Bild:** Hintergrundebenen bis über den Rand (`x=−2…W+2`); Sonne voll sichtbar; E/Wasser/Item/F im Ende ausgeblendet.
- **Hoch-Zoom / Süd:** `WELT_FLAECHE_HOCH = 2.4`; Süd-Wiese mit Beet, Heuballen, Zaun, Teich (HG-Cache, kein `S.rng`); Quer unverändert 4.0.
- **Playlist:** einheitliche Schriftgröße für alle Titel (kein `…`); Banner-Kurznamen (`Karte.KURZ`).
- **Durchspiel-Bot v2:** Wegfindung + Soft-Lock-Fixes (Umfallen schließt Overlay, Rauswurf-`return`, `verlassen` null-sicher, Minispiel-`beendeMinispiel` bei Klick daneben).
- **Ton-Check:** Start-Tipp entsperrt im selben Handler; kein Resume-Spam bei `running`.

## Neu in v09

- **Overlays/Reserve:** Banner, „E:“-Hinweis und Dialog im Hoch in der UI-Reserve (`UI_RESERVE_HOCH_TOUCH = 72`); Uhr kompakt in der oberen Reihe; Quer: Banner am Uhr-Panel (Uhr+Banner ≤ 38 px), Blasen unten mittig ≤ 45 % Breite.
- **Ende-Bild:** genau eine Sonne (`ohneSonne` im Himmel); untere Hälfte mit Weg, Wiese, Büschen, Zaun — keine leere Fläche.
- **Nacht-Schilder/Disko:** dunkler Schildgrund + gecachter Text-Overlay (Kontrast ≥ 4,5:1); Disko ohne ausgebrannten weißen Kern (Neon-Glanz ≤ 0,6× Länge).
- **Figuren/Partikel:** weicher Laufzyklus, Idle-Atmen, pegelabhängiges Torkeln, Prost-Armbogen mit Schaum; Funken-Sterne, Staub beim Laufen (`js/partikel.js`, kein `S.rng`).
- **Innenräume:** Lampen-Flackern, Bierfass-Glanz, rotierende Disko-Spots, Hotel-Uhrzeiger und Pflanzen-Wippen.
- **Quer-Zoom:** `WELT_FLAECHE_QUER = 4.6`, `MIN_WELT_ZOOM = 0.46` (Gebäudenamen ≥ 8 CSS-px).
- **Ton-Check:** erster Tipp entsperrt einmal; Hinweis bleibt bei `running`/visibility aus; Ende ohne Hinweis.

## Neu in v08

- **Schilder / Banner / Blasen:** Hotelschild „Kehrwoche ok“ einzeilig auf dem Gesims; RUNDE-Banner und Uhr frei von Gebäudenamen; Quer-Dialog ≤ 60 % Breite, gestapelt über E/Wasser; NPC-Blasen nicht über Kneipenschild.
- **Nachtgrafik:** Schild-Aufheller (`SCHILD_NACHT_ALPHA`), weichere Fenster/Disko/Laternen (Radius 22), Wiese nachts erkennbar, Abendton warm-orange.
- **Hoch-Zoom / Karte:** Stadtkarte 40×60 (960 px), `WELT_FLAECHE_HOCH ≈ 2.1` — ca. 20 % mehr Welt ohne Schwarzbereich.
- **Grafik Tag:** Wiese mit Ton-Varianten/Halmen, Wege mit Kante/Kies, Wasser mit Schaumsaum, Dächer/Bäume detaillierter (Cache-Sprites).
- **Ende-Bild:** sichtbare Sonne links, opakes Panel oben, Turmschaft nicht durchs Panel, Landschaft darunter.

## Neu in v07

- **Mond-Bug:** `Gfx.hex` parst auch `rgb(…)`; Mond als echte Sichel (kein schwarzer Fleck); Sieg-Daemmerung mit Sonne; Turm verschoben.
- **Ton:** Bestätigungston nach erstem Entsperren; Hinweis klein über der Bedienleiste (Hoch+Touch); YT-Player ≤ 160 px, Touch eingeklappt; Resume nach App-Wechsel.
- **Zoom:** Quer `WELT_FLAECHE_QUER = 4.0` (Welt ≈ 640×352); Hoch unverändert voll.
- **Grafik:** warme Nachtfenster, weichere/kleinere Laternen, kein heller Gebäuderahmen; eine Dunkelfläche Canvas+#bedien.
- **Safe-Area/Drehen:** `orientationchange` mit Nachzug 120/400 ms ohne Zustandsverlust; DPR Hoch-Touch ≤ 2.

## Neu in v06

- **Ende-Bild Hoch:** kompaktes Panel unter den Oben-Knöpfen, Kesselszene sichtbar; Neustart ≥ 44 CSS-px, Tippen irgendwo nach 0,8 s; Ton-Hinweis ausgeblendet.
- **Wackel** nur im Welt-Ausschnitt; **Touch später** → einmal `groesse()` ohne Neustart.
- **Schilder** „Kehrwoche ok“ / „Feinstaub drin“ ohne `…`; Jukebox-Hinweis `YouTube: N Videos`.
- **Hoch+Touch:** `UI_RESERVE_HOCH_TOUCH` ≈ 48, DOM-Leiste 96–140 CSS-px; Overlay-Zeilen/X ≥ 44 CSS-px mit Scroll (▲/▼).
- **Stick:** Totzone 0,18; Mehrfinger Stick+E; Cancel/Blur setzt zurück.
- **Nachtrag:** Stumm-Hinweis ≥ 4 s; Disko/Innenräume füllen die Weltfläche; Zuruf „RUNDE!“ mit Abstand zur Scooter-Leiste.

## Neu in v05

- **Stadtkarte 40×48:** nach Süden erweitert (pxH 768); obere 30 Zeilen unverändert (Türen, Orte, Seed). Südstreifen mit Weg, Park, Wiese, weicher Baum-/Mauer-Abschluss.
- **Hoch-Welt voll:** Welt füllt ≥ 85 % der Canvashöhe; unten nur schmale UI-Reserve (`UI_RESERVE_HOCH`) für Hinweise/Hilfe; E/Wasser-Knöpfe darin/darüber.
- **Debug:** `Saufi.debug.mass()` liefert zusätzlich `weltH`.

## Neu in v04

- **Start per Tipp:** Tippen irgendwo auf dem Startbild startet; nur der Playlist-Eintrag öffnet die Jukebox. Zeile „Tippen zum Start“.
- **Schrift kleiner:** `MIN_SCHRIFT` 7, HUD/Panels/Menüs ~15–20 % kleiner; CSS-Knöpfe und Ton-Hinweis angepasst (Touchfläche ≥ 44 px).
- **Weiter rausgezoomt:** Quer `WELT_FLAECHE_QUER = 3.0`; Mindestzoom 0,5.
- **Hoch-Layout:** Kamerahöhe auf Stadtkartenhöhe (480 px) begrenzt, darunter dunkles UI-Feld; HUD ohne Panel-Overlap; Hinweise nicht über Stick/E/Wasser; `#ton-hinweis` oben mittig unter den Oben-Knöpfen.
- **Debug:** `Saufi.debug.mass()` liefert `{ W, H, VW, VH, zoom }`.

## Neu in v03

- Handy-Optimierung Hoch- und Querformat: `viewport-fit=cover`, Safe-Area, `100dvh`, kein Scrollen/Zoomen.
- Skalierung: Hochformat logisch 320×400 (Spielfeld oben, Bedienung unten), Quer volle Breite; Schrift auf Touch ≥ ~11 CSS-px.
- Touch-Ziele ≥ 44 CSS-px; Menü-/Jukebox-Zeilen auf Touch höher; Joystick links unten, Aktionen rechts unten.
- Joystick-Zone schluckt keine Overlay-Klicks mehr (`pointer-events` bei Overlay und ohne Touch aus).
- Jukebox/Menüs passen in beide Orientierungen (kürzen statt abschneiden); YouTube auf dem Handy klein oben, bei Overlay aus.
- `devicePixelRatio` auf max. 2 begrenzt (Performance).
- **iPhone/Safari (v03b):** `position:fixed` + `-webkit-fill-available`, Doppeltipp-Zoom aus, Touch-Fallback (`touchstart`/`touchend`, `passive: false`) für Joystick und Knöpfe; Start per Tipp.
- **Ton auf iOS:** AudioContext erst bei `touchend`/`pointerup`/`click`, stummer 1-Sample-Puffer, Resume nach Unterbrechung; Hinweis „Tippen für Ton“ / einmalig „Kein Ton? Stummschalter am iPhone prüfen“. YouTube nur nach Geste, `playsinline`.
- **Textfit (v03c):** `Gfx.textInBox` – Text misst, umbricht, verkleinert und kürzt mit `…`, damit nichts aus Panels/Blasen/HUD/Menüs/Schildern läuft; Sprechblasen-Breite am Text.
- **Kamera (v03c):** ~1,5× mehr sichtbare Weltfläche (Hoch- und Querformat); HUD bleibt in Bildschirmkoordinaten lesbar.
- **Grafik (v03c):** sauberere Figuren (Umrisse, Schatten, Laufanimation), detailreichere Fassaden/Innenräume, weichere Licht-/Schattenübergänge.

## Neu in v02

- Schärfere Grafik (hohe Canvas-Auflösung × DPR), lesbare Schriften (mind. ~11 px logisch).
- Jukebox/Playlist und alle Menüs: Esc, X, Klick daneben; Songwahl schließt das Overlay (Bewegung wieder frei).
- Teamstimmung 0: eigener Endtitel („Die Truppe hat dich abgehängt“), nicht „Press F/Umgefallen“.
- Mehr Humor, Sprüche-Pools je Figur/Ort/Pegel, max. 2 Sprechblasen.
- Saufpannen & Mitspieler-Gags (Freund stützen, Hose weg, …), pegelgestuft.
- Drei Trinkspiel-Minispiele an Tresen/Bar (Bierdeckel-Flip, Reaktions-Prost, Maßkrugstemmen), abbrechbar.
- Titel ohne „privat“; Hinweis 18+ bleibt.

> Alle Personen, Orte, Getränke und Werte sind erfunden. Die Promille-Anzeige ist nur ein Spielelement. Das Spiel ruft nicht zum Trinken auf. Trink im echten Leben nur, was Du verträgst, setz Dich nie betrunken ans Steuer und pass auf Deine Freunde auf. Der "Joint" ist nur ein Spiel-Item.

## Starten

**Variante 1: Doppelklick.** `index.html` im Browser öffnen (file://). Alles außer der YouTube-Einbettung funktioniert so.

**Variante 2: lokaler Server** (nötig für die YouTube-Einbettung, siehe Musik):

```
cd press11-saufi-saufi
python3 -m http.server 8000
```

Dann im Browser <http://localhost:8000> öffnen.

Am Startbildschirm Hinweis 18+ bestätigen (E, Enter, Leertaste) oder irgendwo tippen (außer auf „Scooter-Playlist“).

## Steuerung

| Aktion | Tastatur | Touch |
|---|---|---|
| Bewegen | Pfeiltasten oder WASD | Joystick links unten (erscheint dort, wo der Daumen aufsetzt) |
| Aktion (Tür, Bestellen, Essen, Prost, Tanzen) | E, Leertaste oder Enter | runder Knopf rechts unten |
| Press F (Aufstehen / Respekt) | F | Knopf "F" beim Umfallen |
| Wasser trinken / Freund wecken | Q | Knopf "Wasser" |
| Item (Dicke Tüte, Scooter-Boost) | R | Knopf "R" (nur wenn etwas da ist) |
| Scooter-Playlist | P | Knopf ♫ oben rechts |
| Ton an/aus | M | Knopf ♪ |
| Pause / Menü | Escape | – |
| Menüs | Pfeile hoch/runter, E; Tasten 1 bis 3; Antippen | Antippen |
| Debug-Anzeige | ^ (Taste links neben der 1) | – |

Handy: Hoch- und Querformat. Joystick links unten, Aktion/Wasser rechts unten (Safe-Area). Oben rechts: Scooter-Playlist, Ton, Vollbild und Info (Hinweis 18+).

## Spielziel

- Sieg: Um **04:00** stehst Du noch (Standfestigkeit über 0 und Teamstimmung über 0). Eine Runde dauert ca. 12 Minuten (36 Sekunden pro Spielstunde).
- Niederlage: Du fällst um und hast kein zweites Leben, die Teamstimmung fällt auf 0 (alle gehen heim) oder Du bekommst dreimal Hausverbot an der Disko-Tür (Pegel über 2,5).
- Vier Orte: Jaz, Gasthaus Maultäschle, Sophies Brauhaus, Untergrund 07. Dazu Motocross-Park mit Tribüne. Öffnungszeiten: Hotel immer, Gasthaus 11:00 bis 23:00, Kneipe 14:00 bis 03:00, Disko 22:00 bis 04:00, Motocross 12:00 bis 20:00.
- Sechs feste Mittrunden (10:00 Hotel, 12:30 Gasthaus, 15:30 Kneipe, 19:30 Gasthaus, 22:30 und 01:30 Disko). Eine Stunde vorher gibt es eine Warnung, nach dem Ausruf hast Du ca. 20 Sekunden Echtzeit, am Stammtisch zu stehen. Mittrinken, heimlich gegen Alkoholfrei tauschen (Risiko erwischt zu werden, höchstens 3 pro Runde) oder ablehnen (Strafe).
- Essen senkt den Pegel und stärkt, Wasser hilft, Freunde die umfallen kannst Du mit Wasser wecken (Q).
- Disko: im Takt der laufenden Musik tanzen füllt die Scooter-Leiste, bei voller Leiste zündet R den Boost für die ganze Truppe (Verluste halbiert, schneller, 172 BPM).
- Punkte gibt es fürs Durchhalten, nicht für die Menge. Medaillen: Bronze (Standhaft), Silber ab 1000 (Eiserner Saufi), Gold ab 1500 (Kesselkönig/-königin). Der Bestwert wird lokal gespeichert.

## Musik

Es gibt drei Quellen, in dieser Reihenfolge (die erste, die geht):

1. **Eigene MP3s** aus dem Ordner `music/` (falls eingetragen), abgespielt per `<audio>`.
2. **YouTube-Einbettung** (nur Einbetten, nichts wird heruntergeladen) mit vier Videos von Tobi: "Scooter - Hyper Hyper", "Scooter - The Logical Song (Official Video)", "Scooter - One (Always Hardcore) (Official Video HQ)" und "Scooter - How Much Is the Fish?". Die Liste steht in `music/playlist.js` (`Saufi.YOUTUBE`); ein weiteres Video trägt man dort als neue Zeile `{ id: 'VIDEO_ID', titel: 'Scooter - Titel' },` ein (ID = Teil nach `youtu.be/`). Sie startet über den Knopf **Scooter-Playlist** (Menü, Pause-Menü, Jukebox in der Kneipe, Taste P) und danach automatisch in der Diskothek und beim Scooter-Boost (Hyper Hyper). Das Video läuft in einem kleinen, ein-/ausklappbaren Fenster unten links (sichtbar, 220×124). Eingeklappt wird pausiert.
3. **Eigener Hardstyle** per WebAudio (150 BPM Peak, Fis-Moll, Distortion-Kick, Sidechain, Super-Saw-Lead, Riser/Drop) als Fallback. Keine fremden Melodien, keine Samples. Intensität steigt über die Nacht (stückweise BPM 96→150, Gain, Schichten, Filter-Cutoff); Lead ab 23:00, auch in der Disko. Boost spielt 172 BPM. Tanzen zählt diesen live Takt. Mute (N/♬) blendet weich aus, Effekte bleiben.

Die Scooter-Titelliste im Spiel ist nur Text (Hyper Hyper, Move Your Ass!, How Much Is the Fish?, Maria (I Like It Loud), Nessaja, The Logical Song, Weekend!, Jigga Jigga!, One (Always Hardcore), Posse (I Need You on the Floor), Fire). Dazu kommen Text-Einblendungen wie "HYPER HYPER!" und "HOW MUCH IS THE FISH?".

**YouTube geht nur über http://localhost**, nicht über file://. Bei file://, ohne Internet oder bei einem Player-Fehler schaltet das Spiel sauber auf die nächste Quelle um und zeigt kurz einen Hinweis. YouTube wird erst geladen, wenn Du den Knopf "Scooter-Playlist" benutzt hast (die Wahl wird gemerkt).

### Eigene MP3s eintragen

1. MP3-Dateien in den Ordner `music/` legen, zum Beispiel `music/hyper-hyper.mp3`.
2. In `music/playlist.js` eintragen:

   ```js
   Saufi.MUSIK = [
     { datei: 'music/hyper-hyper.mp3', titel: 'Hyper Hyper' },
     { datei: 'music/the-logical-song.mp3', titel: 'The Logical Song' }
   ];
   ```
3. Seite neu laden. Sobald die Liste nicht leer ist, haben diese Lieder Vorrang vor YouTube. Beim Scooter-Boost wird ein Titel mit "hyper" im Namen bevorzugt. Läuft eine Datei nicht, geht es mit der nächsten Quelle weiter.

`music/playlist.js` ist ein normales Script und funktioniert auch per Doppelklick. Im Repo liegt keine MP3, `.gitignore` ignoriert `music/*.mp3`.

## Test- und Debug-Haken

- `?tempo=N`: die Uhr läuft N-mal schneller (zum Beispiel `?tempo=10`).
- `?seed=N`: fester Zufall (Karte, Heimlich-Tausch).
- `?start`: ohne Startbildschirm (nur für Tests). `?figur=raphael` spielt die wählbare Figur, die auf der Karte Probst heißt (hat ein zweites Leben).
- `Saufi.debug()` in der Konsole liefert den Zustand: Uhrzeit (`zeit`), `ort`, `pegel`, `standfestigkeit`, `phase` (start, spiel, umgefallen, ende), `team`, `punkte`, nächste Runde, Musik. Dazu `Saufi.debug.setze({pegel, stand, minute, team, punkte, flaschen, boost, joint})`, `Saufi.debug.tippe('aktion')`, `Saufi.debug.geheZu(ort, station)`, `Saufi.debug.schritte(sekunden)`, `Saufi.debug.musik()`. Die Taste `^` blendet den Zustand live ein.

## Tests

```
node tests/run.js
```

Eigener Runner ohne Abhängigkeiten (lädt die Dateien per `vm`). Er prüft unter anderem RNG, Uhr und Öffnungszeiten, Pegel, Trinkfestigkeit, Standfestigkeit, zweites Leben, Mittrunden, Alkoholfrei-Tausch, Essen, Anwärter-Fortschritt, Joint, Scooter-Boost, Sieg und Niederlage, Karte (alle Türen per A* erreichbar), Ton, Eingabe, Hinweis 18+, die Musikquellen-Logik und spielt zwei komplette Runden durch (Sieg und Niederlage).

## Dateien

```
index.html          Rahmen, Canvas, Knöpfe, YouTube-Fenster, Script-Tags
feedback/           Mini-Seite für Rückmeldungen (Issue-Entwurf auf GitHub)
music/playlist.js   Saufi.MUSIK, Tobis eigene MP3s (standardmäßig leer)
js/                 rng, uhr, charaktere, getraenke, essen, pegel, cheats, runden, ereignisse, punkte,
                    hinweise, speicher, karte, pfad, kamera, eingabe, spieler, npcs, ton, musik, render, main
tests/run.js        Test-Runner
```

Namespace: `window.Saufi`. Alle Orte, Straßen und Produkte sind erfunden.

### v15 Nachtrag

Raphi-Gag und freche Sprechblasen (js/frech.js) halten das Zwei-Blasen-Limit ein, Blasen werden gegeneinander gestaffelt, die Raphi-Sätze sind kurz.
