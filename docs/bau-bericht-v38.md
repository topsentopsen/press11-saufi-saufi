# Bau-Bericht v0.38: Review-Umsetzung

Basis: main 1b69701, VERSION 0.37. gh-pages und der Feedback-Worker bleiben unangetastet.

Quelle: `claude-opus-review.md` (§1, §2a–2j, §3, §4, §5) und `grok-unhinged-review.md` (Top-Picks), freigegeben von Tobi am 30.11.2026 („alles umsetzen“).

## 1 Audio-Feinschliff und Aufteilen

Die ursprünglichen Claude-Optimierungen 6–10, 12 und 14 aus der v18-Runde sind nirgends ausformuliert. Abgeleitet aus der Kategorie „Audio-Feinschliff und Aufteilen“:

- `Ton.drossel`: derselbe Effekt höchstens alle 60 ms (`pling`, `bing`, `schluck`, `treffer`, `fehler`, `roulette`), damit Dauerdrücken keinen Klangbrei stapelt.
- `T.duck(sek)`: Der WebAudio-Beat geht unter Rundenglocke und Taufe auf 35 % und kommt weich zurück. MP3 und YouTube bleiben unberührt.
- Neue Effekte: `treffer(id)` mit eigener Tonhöhe je Spiel, `fehler()` als dumpfer Doppel-Buzz, `roulette(wasser)`.
- Aufteilen: Die neuen Spiele liegen in `js/trinkspiele.js`, nicht in `minispiele.js` oder `main.js`. Die Rundenregeln (Duell, Finale, Roulette, Freiglas) liegen in `runden.js`, `main.js` verdrahtet nur.

## Runden (runden.js)

`PLAN` hat `titel`, `ausruf` und optional `regel` (`duell`, `finale`). Beim Ausruf setzt `beimAusruf` die Finale-Gläser nach Team und löst ein Kings-Freiglas ein. `tausche` verweigert im Finale. `duell`, `roulette` und `freiesGlas` liefern Wirkungs-Objekte wie `trinke`. Die Anwärter-IDs für `peinlich` kommen aus `Charaktere.LISTE`.

## Minispiele

Deckel: Phase akkumuliert (`ph`), Tempo 5,2 + 0,5 je Treffer, Schwelle 0,78 + 0,03 je Treffer, Fehldruck −1 und 0,5 s Cooldown. Prost: Fehlstart −1 (nicht unter 0) und Ruf +0,4 s später. `eintraegeFuerOrt` kommt aus `IDEEN`.

## Pannen

Fünf Stuttgart-Pannen (Stufe 0, 1, 2, 2, 3). `wuerflePanne(p, rng, pegel, ctx)`: Mit `ctx.frist` zieht es zu 60 % aus `FRIST_BEVORZUGT` und halbiert den Cooldown. `main.js` würfelt in Vorwarnung und Frist doppelt so oft. `hose_galerie` hat `team: 0` statt `-0`.

## Bekannt

- Die Taufe läuft nur, wenn der Kehraus getrunken wird. Wird er verpasst oder abgelehnt, bleiben vorgemerkte Aufnahmen ohne Zeremonie und ohne die 200 Punkte.
- Nicht auf echtem Gerät gespielt, nur Node-Tests mit Fake-DOM und Mock-Canvas.
