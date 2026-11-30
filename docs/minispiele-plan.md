# Minispiele / Trinkspiele (v02)

Kurz (< 45 s), Tastatur + Touch, jederzeit Esc / X / Klick daneben abbrechbar. Uhr läuft weiter (wie bei anderen Non-Pause-Overlays).

| # | Idee | Ort | Steuerung | Dauer | Effekt |
|---|------|-----|-----------|------:|--------|
| 1 | **Bierdeckel-Flip** | Kneipe | E im Takt (Balken hoch) | ~18 s | +80, Pegel +0,05, Team +1 |
| 2 | **Reaktions-Prost** | Kneipe/Gasthaus/Disko | E genau wenn „PROST!“ | ~14 s | +70, Pegel +0,08, Team +1 |
| 3 | **Maßkrugstemmen** | Kneipe/Disko | E spammen, nicht überkippen | ~22 s | +90, Pegel +0,1, Stand +3 |
| 4 | **Press11-Deck** (Kings, Kehrwoche-Cup) | Gasthaus/Kneipe | vier Karten: Reaktion, Stillhalten, Takt, A/B | ~25 s | König: nächste Mittrunde ein Glas weniger |
| 5 | **Schlossgarten-Flunky** | Kneipe/Disko | Wurf (Balken), Sprint-Trinken, Gegner stören | ~30 s | +90, Team +1 (einmal pro Ort) |
| 6 | **Zapfhahn-Rhythmus: das 7-Minuten-Pils** (ID `rhytmus`) | Kneipe | Warten, bis der Schaum unter der Marke ist | ~24 s | +80, Stand +2 |
| 7 | **Beichte im Besen** (Wahrheit oder Kurzer) | Gasthaus | A/B/C wählen | ~40 s | Wahrheit: Team/Anwärter, Kurzer: Punkte + Pegel |

**Eingebaut (beste 3):** Bierdeckel-Flip, Reaktions-Prost, Maßkrugstemmen — `js/minispiele.js`, Start über Tresen-/Bar-Menü („Minispiel: …“).

**v27:** Maßkrugstemmen hält im engen Fenster (nicht nur tippen). Disko Shot-Train: zwei Kurze in fünf Sekunden, nur an der Disko. Mäxle, Dampfhammer und Sinnlos saufen bleiben als Gag-Alias mit dem Hinweis „eigentlich dasselbe“.

**v38:** Dampfhammer ist eine Tisch-Trommel (Takt wird schneller, erster Fehler beendet die Serie), Sinnlos saufen ein Chaos-Medley aus drei Mikro-Runden. Kings, Flunky, Rhythmus und Truth sind gebaut (`js/trinkspiele.js`). Keine Gag-Aliase mehr. Fehlversuche zählen in `mg.fehler` und lösen eine Pöbel-Zeile aus.
