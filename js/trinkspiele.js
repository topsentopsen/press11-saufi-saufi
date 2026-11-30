/* v0.38: echte Trinkspiele statt Gag-Aliase und Platzhalter (aus minispiele.js ausgelagert).
   Dampfhammer (Tisch-Trommel), Sinnlos saufen (Chaos-Medley), Kings (Press11-Deck), Flunky (Schlossgarten),
   Rhythmus (7-Minuten-Pils) und Truth (Beichte im Besen). Gleiche Schnittstelle wie Minispiele:
   starte(id, rng, ort) -> mg, update(mg, dt, aktion, opt), wahl(mg, id, daten), belohnung(mg).
   Zufall nur über das übergebene rng, Fehlversuche zählen in mg.fehler. */
(function (g) {
  'use strict';
  var Saufi = g.Saufi = g.Saufi || {};

  var IDS = { dampfhammer: true, sinnlos: true, kings: true, flunky: true, rhytmus: true, truth: true };
  function kann(id) { return !!IDS[id]; }
  function zahl(rng) { return rng && rng.next ? rng.next() : 0.5; }
  function mische(arr, rng) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(zahl(rng) * (i + 1)); var x = a[i]; a[i] = a[j]; a[j] = x; }
    return a;
  }
  function fehler(mg) { mg.fehler = (mg.fehler || 0) + 1; }
  function abbrechen() { return { label: 'Abbrechen', id: 'zurueck' }; }
  function basis(id, titel, dauer, ziel, rng, ort, hinweis, label) {
    return { id: id, art: 'minispiel', modul: 'trinkspiele', titel: titel, t: 0, dauer: dauer, ziel: ziel, score: 0, fehler: 0,
      rng: rng, ort: ort || '', hinweis: hinweis, feedback: '', index: 0,
      eintraege: [{ label: label || 'Los! (E)', id: 'mg_aktion' }, abbrechen()] };
  }
  function ende(mg, sieg, text) { mg.fertig = true; mg.erfolg = !!sieg; if (text) mg.feedback = text; return mg; }

  // ---------------------------------------------------------------- Dampfhammer: Tisch-Trommel
  // Der Hammer schlägt im Takt. Drück auf den Schlag; jeder Treffer macht den Takt schneller. Der erste Fehler beendet die Serie.
  var HAMMER = { start: 0.9, faktor: 0.9, min: 0.35, fenster: 0.2, ziel: 5 };
  var HAMMER_CHOR = { 5: 'Ritzi haut mit!', 10: 'Der ganze Tisch hämmert!', 15: 'Der Wirt kommt und haut mit!' };
  function hammerStart(rng, ort) {
    var mg = basis('dampfhammer', 'Dampfhammer', 25, HAMMER.ziel, rng, ort,
      'Tisch-Trommel: Drück genau auf den Schlag. Jeder Treffer macht den Takt schneller, der erste Fehler beendet die Serie.', 'Im Takt hauen (E)');
    mg.takt = HAMMER.start; mg.phaseT = 0; mg.phase = 'trommel';
    return mg;
  }
  function hammerUpdate(mg, dt, aktion) {
    mg.phaseT += dt;
    var imFenster = mg.phaseT >= mg.takt - HAMMER.fenster && mg.phaseT <= mg.takt + HAMMER.fenster;
    if (aktion) {
      if (imFenster) {
        mg.score += 1;
        mg.phaseT -= mg.takt;
        mg.takt = Math.max(HAMMER.min, mg.takt * HAMMER.faktor);
        mg.feedback = HAMMER_CHOR[mg.score] || ('Serie ' + mg.score + '. BUMM!');
        mg.schlag = (mg.schlag || 0) + 1;
      } else {
        fehler(mg);
        return ende(mg, mg.score >= mg.ziel, 'Aus em Takt! Serie ' + mg.score + '.');
      }
    } else if (mg.phaseT > mg.takt + HAMMER.fenster) {
      fehler(mg);
      return ende(mg, mg.score >= mg.ziel, 'Schlag verpasst. Serie ' + mg.score + '.');
    }
    mg.balken = Math.max(0, Math.min(1, mg.phaseT / mg.takt));
    mg.eintraege[0].label = imFenster ? 'BUMM – JETZT! (E)' : 'Im Takt hauen (E)';
    mg.haltText = 'Takt ' + mg.takt.toFixed(2) + ' s · Serie ' + mg.score;
    return mg;
  }

  // ---------------------------------------------------------------- Sinnlos saufen: Chaos-Medley
  // Drei Mikro-Runden aus Deckel, Prost, Krug und „JETZT NICHT DRÜCKEN“. Zwei von drei gewinnen.
  var SINNLOS = { runden: 3, sub: 6, nicht: 3, karte: 1.2, pool: ['deckel', 'prost', 'krug', 'nicht'] };
  var SINNLOS_KARTEN = ['Warum? Darum.', 'Sinnlos. Wie S21.', 'Keiner weiß, was passiert. Wie beim Nachtbus.'];
  var SINNLOS_REGEL = { deckel: 'Deckel flippen! Ein Treffer reicht.', prost: 'Auf den Ruf drücken, nicht auf PROBST!', krug: 'Krug stemmen und halten!', nicht: 'JETZT NICHT DRÜCKEN.' };
  function sinnlosStart(rng, ort) {
    var mg = basis('sinnlos', 'Sinnlos saufen', 24, 2, rng, ort, 'Chaos-Medley: drei Mikro-Spiele hintereinander, jedes mit eigener Regel. Zwei von drei gewinnen.', 'Wart…');
    mg.kette = []; for (var i = 0; i < SINNLOS.runden; i++) mg.kette.push(SINNLOS.pool[Math.floor(zahl(rng) * SINNLOS.pool.length)]);
    mg.nr = 0; mg.phase = 'karte'; mg.kt = SINNLOS.karte; mg.sub = null;
    mg.feedback = SINNLOS_KARTEN[0] + ' Gleich: ' + SINNLOS_REGEL[mg.kette[0]];
    return mg;
  }
  function sinnlosSub(mg) {
    var id = mg.kette[mg.nr], sub;
    if (id === 'nicht') sub = { id: 'nicht', t: 0, dauer: SINNLOS.nicht, score: 0, fehler: 0, eintraege: [{ label: 'NICHT DRÜCKEN', id: 'mg_aktion' }] };
    else {
      sub = Saufi.Minispiele.starte(id, mg.rng, mg.ort);
      sub.dauer = SINNLOS.sub; sub.ziel = 1;
    }
    mg.sub = sub; mg.phase = 'spiel';
    mg.feedback = SINNLOS_REGEL[id];
    mg.eintraege[0].label = sub.eintraege[0].label;
  }
  function sinnlosUpdate(mg, dt, aktion, opt) {
    if (mg.phase === 'karte') {
      mg.kt -= dt;
      if (aktion) mg.feedback = 'Noch nicht. ' + SINNLOS_REGEL[mg.kette[mg.nr]];
      if (mg.kt <= 0) sinnlosSub(mg);
      return mg;
    }
    var sub = mg.sub, vorFehler = sub.fehler || 0;
    if (sub.id === 'nicht') {
      sub.t += dt;
      if (aktion) { sub.fertig = true; sub.erfolg = false; sub.feedback = 'Gedrückt. Sinnlos, aber falsch.'; }
      else if (sub.t >= sub.dauer) { sub.fertig = true; sub.erfolg = true; sub.feedback = 'Stillgehalten!'; }
      mg.balken = Math.min(1, sub.t / sub.dauer);
    } else {
      Saufi.Minispiele.update(sub, dt, aktion, opt);
      mg.balken = sub.balken;
      if (sub.feedback) mg.feedback = sub.feedback;
      if (sub.eintraege && sub.eintraege[0]) mg.eintraege[0].label = sub.eintraege[0].label;
    }
    if ((sub.fehler || 0) > vorFehler) fehler(mg);
    if (sub.fertig) {
      if (sub.erfolg) mg.score += 1; else if ((sub.fehler || 0) === vorFehler) fehler(mg);
      mg.nr += 1;
      if (mg.nr >= mg.kette.length) return ende(mg, mg.score >= mg.ziel, mg.score + ' von ' + mg.kette.length + '. ' + (mg.score >= mg.ziel ? 'Sinnlos gewonnen.' : 'Sinnlos verloren.'));
      mg.phase = 'karte'; mg.kt = SINNLOS.karte; mg.sub = null;
      mg.feedback = SINNLOS_KARTEN[mg.nr % SINNLOS_KARTEN.length] + ' Gleich: ' + SINNLOS_REGEL[mg.kette[mg.nr]];
      mg.eintraege[0].label = 'Wart…';
    }
    return mg;
  }

  // ---------------------------------------------------------------- Kings: Press11-Deck (Kehrwoche-Cup)
  // Vier Karten, jede eine Mikro-Aktion. Wer drei übersteht, ist König und darf bei der nächsten Mittrunde ein Glas verschenken.
  var KARTE_SEK = 5;
  var KINGS_DECK = [
    { id: 'kehrwoche', art: 'reaktion', t: 'Kehrwoche! Wenn JETZT kommt, sofort drücken. Der Letzte trinkt.' },
    { id: 'feinstaub', art: 'still', t: 'Feinstaubalarm: 3 Sekunden nicht drücken. Wer drückt, trinkt.' },
    { id: 'haeuslebauer', art: 'takt', t: 'Häuslebauer: Drück 4× in 3 Sekunden.' },
    { id: 'gruss', art: 'wahl', t: 'Schwäbischer Gruß: Sag „Ha noi!“ – oder trink.',
      a: { label: 'A: „Ha noi!“', ok: true, text: 'Stöckle nickt. Des war schwäbisch.' }, b: { label: 'B: Trinken', ok: false, text: 'Lieber trinken als schwätzen. Auch eine Haltung.' } },
    { id: 'auto', art: 'wahl', t: 'Daimler oder Porsche? Falsche Antwort gibt es nicht. Beide trinken.',
      a: { label: 'A: Daimler', ok: true, text: 'Untertürkheim jubelt.' }, b: { label: 'B: Porsche', ok: true, text: 'Zuffenhausen jubelt.' } },
    { id: 'staeffele', art: 'wahl', t: 'Wie viele Stäffele hat Stuttgart?',
      a: { label: 'A: Zu viele', ok: true, text: 'Richtig. Die Waden wissen es.' }, b: { label: 'B: Noch mehr', ok: true, text: 'Auch richtig. Stuttgart ist steil.' } },
    { id: 'probstkarte', art: 'wahl', t: 'Probst-Karte: Ist Probst bereit für Press11?',
      a: { label: 'A: Ja', ok: true, text: 'Alle buhen. Probst strahlt trotzdem.' }, b: { label: 'B: Noch nicht', ok: true, text: 'Probst bleibt Anwärter, bis er Gas gibt.' } }
  ];
  function kingsStart(rng, ort) {
    var mg = basis('kings', 'Press11-Deck', 25, 3, rng, ort, 'Kehrwoche-Cup: vier Karten, jede eine kleine Aufgabe. Wer drei übersteht, wird König.', 'Karte… (E)');
    mg.karten = mische(KINGS_DECK, rng).slice(0, 4);
    mg.k = -1; mg.ueberstanden = 0;
    kingsNaechste(mg);
    return mg;
  }
  function kingsNaechste(mg) {
    mg.k += 1;
    if (mg.k >= mg.karten.length) return ende(mg, mg.score >= mg.ziel, mg.score >= mg.ziel ? 'König! Bei der nächsten Mittrunde darfst du ein Glas verschenken.' : 'Kein König. ' + mg.score + ' von 4 Karten.');
    var c = mg.karten[mg.k];
    mg.karte = { def: c, t: 0, phase: 'laeuft', zaehler: 0, jetztAb: c.art === 'reaktion' ? 0.6 + zahl(mg.rng) * 0.8 : 0 };
    mg.hinweis = 'Karte ' + (mg.k + 1) + '/4: ' + c.t;
    mg.index = 0;
    if (c.art === 'wahl') mg.eintraege = [{ label: c.a.label, id: 'tw_a' }, { label: c.b.label, id: 'tw_b' }, abbrechen()];
    else mg.eintraege = [{ label: c.art === 'still' ? 'Finger weg…' : (c.art === 'takt' ? 'Hämmern (E) 0/4' : 'Wart…'), id: 'mg_aktion' }, abbrechen()];
    return mg;
  }
  function kingsKarteEnde(mg, ok, text) {
    if (ok) { mg.score += 1; } else fehler(mg);
    mg.feedback = (ok ? '✓ ' : '✗ ') + text;
    return kingsNaechste(mg);
  }
  function kingsUpdate(mg, dt, aktion) {
    var k = mg.karte; if (!k) return mg;
    var c = k.def;
    k.t += dt;
    if (c.art === 'reaktion') {
      var jetzt = k.t >= k.jetztAb;
      mg.eintraege[0].label = jetzt ? 'JETZT! (E)' : 'Wart…';
      if (aktion) return kingsKarteEnde(mg, jetzt, jetzt ? 'Schnell genug. Die anderen kehren.' : 'Zu früh. Du kehrst und trinkst.');
      if (jetzt && k.t > k.jetztAb + 0.8) return kingsKarteEnde(mg, false, 'Zu langsam. Du trinkst.');
    } else if (c.art === 'still') {
      if (aktion) return kingsKarteEnde(mg, false, 'Gedrückt. Feinstaub in der Lunge, Schnaps im Glas.');
      if (k.t >= 3) return kingsKarteEnde(mg, true, 'Stillgehalten. Die Luft ist wieder rein.');
      mg.balken = Math.min(1, k.t / 3);
    } else if (c.art === 'takt') {
      if (aktion) { k.zaehler += 1; mg.eintraege[0].label = 'Hämmern (E) ' + k.zaehler + '/4'; }
      if (k.zaehler >= 4) return kingsKarteEnde(mg, true, 'Häusle steht. Schaffe, schaffe!');
      if (k.t >= 3) return kingsKarteEnde(mg, false, 'Rohbau. Du trinkst.');
      mg.balken = Math.min(1, k.zaehler / 4);
    } else if (c.art === 'wahl') {
      if (k.t >= KARTE_SEK) return kingsKarteEnde(mg, false, 'Zu lang überlegt. Du trinkst.');
    }
    return mg;
  }
  function kingsWahl(mg, id) {
    var k = mg.karte; if (!k || k.def.art !== 'wahl') return mg;
    var w = id === 'tw_a' ? k.def.a : (id === 'tw_b' ? k.def.b : null);
    if (!w) return mg;
    return kingsKarteEnde(mg, w.ok, w.text);
  }

  // ---------------------------------------------------------------- Flunky: Schlossgarten-Flunky
  // Wurf (Balken), dann Sprint-Trinken gegen Bundschuhs Laufzeit. Daneben: der Gegner trinkt, du kannst ihn einmal stören.
  var FLUNKY = { wurfTempo: 4.2, wurfSchwelle: 0.75, sprintSek: 3.5, sprintPlus: 0.12, sprintFall: 0.2, gegnerSek: 2.5, stoerVon: 1.0, stoerBis: 1.6, ziel: 2 };
  function flunkyStart(rng, ort) {
    var mg = basis('flunky', 'Schlossgarten-Flunky', 30, FLUNKY.ziel, rng, ort,
      'Vor dem Theo, Schlossgarten: Wurf auf die Flasche (Balken voll), dann ex trinken, bevor Bundschuh zurück ist. Zwei Flaschen gewinnen.', 'Werfen! (E)');
    mg.phase = 'wurf'; mg.ph = 0; mg.kraft = 0; mg.uhr = 0; mg.gegner = 0;
    return mg;
  }
  function flunkyUpdate(mg, dt, aktion) {
    if (mg.phase === 'wurf') {
      mg.ph += dt * FLUNKY.wurfTempo;
      var p = 0.5 + 0.5 * Math.sin(mg.ph);
      mg.balken = p;
      if (aktion) {
        if (p > FLUNKY.wurfSchwelle) {
          mg.phase = 'sprint'; mg.kraft = 0; mg.uhr = FLUNKY.sprintSek;
          mg.feedback = 'Flasche fällt! Trinken, trinken – Bundschuh rennt.'; mg.eintraege[0].label = 'Exen! (E spammen)';
        } else {
          fehler(mg); mg.phase = 'gegner'; mg.uhr = FLUNKY.gegnerSek; mg.gestoert = false;
          mg.feedback = 'Daneben! Jetzt trinkt der Gegner. Bei STÖREN! drücken.'; mg.eintraege[0].label = 'Wart…';
        }
      }
    } else if (mg.phase === 'sprint') {
      mg.uhr -= dt;
      mg.kraft = Math.max(0, mg.kraft - dt * FLUNKY.sprintFall);
      if (aktion) mg.kraft += FLUNKY.sprintPlus;
      mg.balken = Math.min(1, mg.kraft);
      if (mg.kraft >= 1) {
        mg.score += 1;
        if (mg.score >= mg.ziel) return ende(mg, true, 'Zweite Flasche leer. Schlossgarten gehört Press11!');
        mg.phase = 'wurf'; mg.feedback = 'Flasche leer, bevor Bundschuh zurück ist!'; mg.eintraege[0].label = 'Werfen! (E)';
      } else if (mg.uhr <= 0) {
        fehler(mg); mg.phase = 'wurf'; mg.feedback = 'Bundschuh ist zurück. Flasche steht wieder.'; mg.eintraege[0].label = 'Werfen! (E)';
      }
    } else if (mg.phase === 'gegner') {
      var lief = FLUNKY.gegnerSek - mg.uhr;
      mg.uhr -= dt;
      var fenster = lief >= FLUNKY.stoerVon && lief <= FLUNKY.stoerBis;
      mg.eintraege[0].label = fenster ? 'STÖREN! (E)' : 'Wart…';
      mg.balken = Math.min(1, lief / FLUNKY.gegnerSek);
      if (aktion && !mg.gestoert) {
        if (fenster) { mg.gestoert = true; mg.feedback = 'Gestört! Der Gegner verschluckt sich.'; }
        else { fehler(mg); mg.feedback = 'Zu früh gestört. Schiri pfeift.'; }
      }
      if (mg.uhr <= 0) {
        if (!mg.gestoert) mg.gegner += 1;
        if (mg.gegner >= FLUNKY.ziel) return ende(mg, false, 'Der Gegner hat zwei Flaschen leer. Verloren.');
        mg.phase = 'wurf'; mg.feedback = mg.gestoert ? 'Gegner hat nichts geschafft. Dein Wurf.' : 'Gegner hat eine Flasche. Dein Wurf.'; mg.eintraege[0].label = 'Werfen! (E)';
      }
    }
    mg.haltText = 'Du ' + mg.score + ' : ' + mg.gegner + ' Gegner';
    return mg;
  }

  // ---------------------------------------------------------------- Rhythmus: das 7-Minuten-Pils
  // Geduld statt Reaktion: Erst drücken, wenn der Schaum unter der Marke ist. Zu früh schäumt über, zu spät steht es ab.
  var PILS = { sinkt: 0.18, marke: 0.55, markeSchritt: 0.1, ueber: 1.15, abgestanden: 0.3, ziel: 3 };
  var PILS_TEXTE = ['Erster Ansatz.', 'Zweiter. Wirt nickt.', 'Krone sitzt. Des isch a Pils.'];
  function pilsStart(rng, ort) {
    var mg = basis('rhytmus', 'Zapfhahn-Rhythmus: das 7-Minuten-Pils', 24, PILS.ziel, rng, ort,
      'Drei Ansätze. Erst zapfen (E), wenn der Schaum unter die Marke gesunken ist. Zu früh schäumt es über, zu lange warten macht es schal.', 'Zapfen (E)');
    mg.schaum = 1; mg.marke = PILS.marke; mg.phase = 'setzt';
    return mg;
  }
  function pilsUpdate(mg, dt, aktion) {
    mg.schaum -= dt * PILS.sinkt;
    if (aktion) {
      if (mg.schaum <= mg.marke) {
        mg.score += 1; mg.feedback = PILS_TEXTE[Math.min(PILS_TEXTE.length - 1, mg.score - 1)];
        mg.schaum = 1; mg.marke -= PILS.markeSchritt;
        if (mg.score >= mg.ziel) return ende(mg, true, 'Ha, des hätt i ned besser zapft.');
      } else { fehler(mg); mg.schaum = PILS.ueber; mg.feedback = 'Schäumt über. Wirt seufzt.'; }
    } else if (mg.schaum < mg.marke - PILS.abgestanden) {
      fehler(mg); mg.schaum = 1; mg.feedback = 'Abgestanden. Neu ansetzen.';
    }
    mg.balken = Math.max(0, Math.min(1, mg.schaum));
    mg.haltText = 'Schaum ' + Math.round(Math.max(0, mg.schaum) * 100) + ' % · Marke ' + Math.round(mg.marke * 100) + ' %';
    return mg;
  }

  // ---------------------------------------------------------------- Truth: Beichte im Besen
  // Drei Insider-Fragen. Wahrheit gibt wenig Punkte, dafür Team- oder Anwärter-Wirkung. Kurzer gibt Punkte und Pegel.
  var KURZER = { punkte: 30, pegel: 0.1 };
  var BEICHTE = [
    { id: 'hecke', frage: 'Hast du gesehen, wer Probst durch die Hecke geschoben hat?',
      antworten: [{ label: 'A: „Ich war\'s.“', team: 1, anwaerter: { raphael: -5 }, reaktion: 'Himmelsbach: „Ich hab\'s gefilmt.“' }] },
    { id: 'schuhe', frage: 'Wo sind deine Schuhe von letztem Mal?',
      antworten: [{ label: 'A: „Frag Bundschuh.“', team: 1, reaktion: 'Bundschuh: „Ich hab nur die hässlichen gefunden.“' }] },
    { id: 'elon', frage: 'Wer hat Tobi das letzte Mal ohne Elon-Thema reden hören?',
      antworten: [{ label: 'A: „Niemand.“', punkte: 20, reaktion: 'Tobi: „Elon hätte die Frage besser gestellt.“' }] },
    { id: 'probst', frage: 'Ist Probst bereit für Press11?',
      antworten: [{ label: 'A: „Ja.“', anwaerter: { raphael: 10 }, reaktion: 'Alle buhen. Probst strahlt trotzdem.' },
        { label: 'B: „Noch nicht.“', team: 1, reaktion: 'Probst, noch Anwärter. Gib mehr Gas!' }] },
    { id: 'schorle', frage: 'Wer hat heute schon „Weinschorle“ gesagt?',
      antworten: [{ label: 'A: „Stöckle.“', punkte: 15, reaktion: 'Stöckle: „Des koschd extra!“' }] }
  ];
  function truthStart(rng, ort) {
    var mg = basis('truth', 'Beichte im Besen', 40, 3, rng, ort, 'Drei Fragen. Wahrheit bringt Team oder Anwärter-Ansehen, Kurzer bringt Punkte und Pegel.', '');
    mg.fragen = mische(BEICHTE, rng).slice(0, 3); mg.f = -1;
    mg.summe = { punkte: 0, pegel: 0, team: 0, anwaerter: {} };
    truthNaechste(mg);
    return mg;
  }
  function truthNaechste(mg) {
    mg.f += 1;
    if (mg.f >= mg.fragen.length) return ende(mg, true, (mg.feedback ? mg.feedback + ' ' : '') + 'Beichte vorbei.');
    var q = mg.fragen[mg.f];
    mg.hinweis = 'Frage ' + (mg.f + 1) + '/3: ' + q.frage;
    mg.eintraege = q.antworten.map(function (a, i) { return { label: a.label, id: 'tw_wahrheit', daten: i }; });
    mg.eintraege.push({ label: String.fromCharCode(65 + q.antworten.length) + ': Kurzer statt Antwort', id: 'tw_kurzer' });
    mg.eintraege.push(abbrechen());
    mg.index = 0;
    return mg;
  }
  function truthWahl(mg, id, daten) {
    var q = mg.fragen && mg.fragen[mg.f]; if (!q) return mg;
    var s = mg.summe;
    if (id === 'tw_kurzer') {
      s.punkte += KURZER.punkte; s.pegel += KURZER.pegel;
      mg.feedback = 'Kurzer! Feigling, aber Prost.';
    } else if (id === 'tw_wahrheit') {
      var a = q.antworten[daten | 0] || q.antworten[0];
      s.punkte += 10 + (a.punkte || 0);
      if (a.team) s.team += a.team;
      if (a.anwaerter) Object.keys(a.anwaerter).forEach(function (k) { s.anwaerter[k] = (s.anwaerter[k] || 0) + a.anwaerter[k]; });
      mg.feedback = a.reaktion || 'Ehrlich. Respekt.';
    } else return mg;
    mg.score += 1;
    return truthNaechste(mg);
  }

  // ---------------------------------------------------------------- Schnittstelle
  function starte(id, rng, ort) {
    if (id === 'dampfhammer') return hammerStart(rng, ort);
    if (id === 'sinnlos') return sinnlosStart(rng, ort);
    if (id === 'kings') return kingsStart(rng, ort);
    if (id === 'flunky') return flunkyStart(rng, ort);
    if (id === 'rhytmus') return pilsStart(rng, ort);
    if (id === 'truth') return truthStart(rng, ort);
    return null;
  }
  function update(mg, dt, aktion, opt) {
    if (!mg || mg.fertig) return mg;
    if (mg.id === 'dampfhammer') return hammerUpdate(mg, dt, aktion);
    if (mg.id === 'sinnlos') return sinnlosUpdate(mg, dt, aktion, opt);
    if (mg.id === 'kings') return kingsUpdate(mg, dt, aktion);
    if (mg.id === 'flunky') return flunkyUpdate(mg, dt, aktion);
    if (mg.id === 'rhytmus') return pilsUpdate(mg, dt, aktion);
    return mg;   // truth läuft nur über wahl
  }
  function wahl(mg, id, daten) {
    if (!mg || mg.fertig) return mg;
    if (mg.id === 'kings') return kingsWahl(mg, id);
    if (mg.id === 'truth') return truthWahl(mg, id, daten);
    return mg;
  }
  // Verlierer trinken mehr als Gewinner. Team gibt es nur noch bei Spielen, die wirklich Teamgefühl machen (main.js deckelt pro Ort).
  function belohnung(mg) {
    var ok = !!(mg && mg.erfolg), b;
    if (!mg) return { punkte: 0, pegel: 0, team: 0, text: 'Minispiel abgebrochen.' };
    if (mg.id === 'dampfhammer') {
      if (mg.score > 10) b = { punkte: 100, pegel: 0.03, team: 1, text: 'Dampfhammer! Serie ' + mg.score + '. Der ganze Tisch hämmert.' };
      else if (mg.score >= 5) b = { punkte: 60, pegel: 0.03, team: 1, text: 'Dampfhammer: Serie ' + mg.score + '. Ordentlich gehämmert.' };
      else b = { punkte: 10 + mg.score * 5, pegel: 0.08, team: 0, text: 'Dampfhammer: Serie ' + mg.score + '. Wer zuerst raus ist, trinkt.' };
    } else if (mg.id === 'sinnlos') {
      b = ok ? { punkte: 70, pegel: 0.05, team: 1, text: 'Sinnlos saufen gewonnen. Warum? Darum.' }
        : { punkte: 10, pegel: 0.06, team: 0, text: 'Sinnlos saufen verloren. Sinnlos getrunken.' };
    } else if (mg.id === 'kings') {
      b = ok ? { punkte: 60, pegel: 0.03, team: 0, freiGlas: 1, text: 'König vom Press11-Deck! Nächste Mittrunde: ein Glas weniger.' }
        : { punkte: 10 + mg.score * 5, pegel: 0.06, team: 0, text: 'Kein König (' + mg.score + '/4). Trinken.' };
    } else if (mg.id === 'flunky') {
      b = ok ? { punkte: 90, pegel: 0.1, team: 1, text: 'Flunky gewonnen! Schlossgarten-Legende.' }
        : { punkte: 15, pegel: 0.12, team: 0, text: 'Flunky verloren. Der Gegner feiert.' };
    } else if (mg.id === 'rhytmus') {
      b = ok ? { punkte: 80, pegel: 0.05, team: 0, stand: 2, text: 'Wirt: „Ha, des hätt i ned besser zapft.“' }
        : { punkte: 10, pegel: 0.06, team: 0, text: 'Wirt: „Gib her, Bua.“' };
    } else if (mg.id === 'truth') {
      var s = mg.summe || { punkte: 0, pegel: 0, team: 0, anwaerter: {} };
      b = { punkte: s.punkte, pegel: s.pegel, team: s.team, anwaerter: s.anwaerter, text: 'Beichte im Besen: ' + (mg.score || 0) + ' Fragen überstanden.' };
    } else b = { punkte: 5, pegel: 0.02, team: 0, text: 'Minispiel vorbei.' };
    return b;
  }

  Saufi.Trinkspiele = {
    kann: kann, starte: starte, update: update, wahl: wahl, belohnung: belohnung,
    HAMMER: HAMMER, SINNLOS: SINNLOS, KINGS_DECK: KINGS_DECK, FLUNKY: FLUNKY, PILS: PILS, BEICHTE: BEICHTE, KURZER: KURZER
  };
})(globalThis);
