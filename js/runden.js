/* Mittrunden: feste Zeiten und Orte, Vorwarnung, Ausruf, Pflicht, Teamstimmung (0 bis 5), Strafe, Anwaerter-Fortschritt.
   Alles in Spielminuten. Die Funktionen liefern Wirkungs-Objekte; main.js wendet sie auf Pegel, Punkte usw. an. */
(function (g) {
  'use strict';
  var Saufi = g.Saufi = g.Saufi || {};

  var VORLAUF_MIN = 60;      // Vorwarnung eine Spielstunde vorher
  var FRIST_MIN = 33;        // ca. 20 Sekunden Echtzeit nach dem Ausruf Zeit, am Tisch zu stehen
  var TEAM_START = 3, TEAM_MAX = 5, STRAFE_STAND = 15;

  // 6 feste Runden (v01). Reihenfolge ist fest (kein Zufall).
  // v0.38: Stuttgart-Titel und Ausruf-Text je Runde (nur Text), dazu eine Sonderregel:
  // duell = Bierdeckel-Gericht (Runde 3), finale = Kehraus (Runde 6, Gläser nach Team, kein Tauschen, Roulette).
  var PLAN = [
    { zeit: 10 * 60, ort: 'hotel', glaeser: 2, getraenk: 'radler', titel: 'Weckle-Runde',
      ausruf: 'Zehn Uhr, Frühstücksbuffet. Probst klopft mit dem Löffel ans Glas: „Press11, Abfahrt! Zwei Radler, bevor die Kehrwoche-Oma guckt.“' },
    { zeit: 12 * 60 + 30, ort: 'restaurant', glaeser: 3, getraenk: 'radler', titel: 'Besen-Viertele',
      ausruf: 'Mittagessen wie im Besen. Drei Gläser auf den Tisch. Wer jetzt „Weinschorle“ sagt, zahlt.' },
    { zeit: 15 * 60 + 30, ort: 'kneipe', glaeser: 2, getraenk: 'pils', titel: 'Bierdeckel-Gericht', regel: 'duell',
      ausruf: 'Stöckle knallt einen Bierdeckel auf den Tisch: „Wer verliert, trinkt meins mit.“' },
    { zeit: 19 * 60 + 30, ort: 'restaurant', glaeser: 3, getraenk: 'pils', titel: 'Tischrede',
      ausruf: 'Abendessen. Himmelsbach steht auf, Glas in der Hand: „Auf Press11 – schaffe, schaffe, saufe!“' },
    { zeit: 22 * 60 + 30, ort: 'disko', glaeser: 2, getraenk: 'kurzer', titel: 'Theo-Runde',
      ausruf: 'Der DJ dreht leiser. Himmelsbach brüllt über die Bar: „ZWEI KURZE, PRESS11, JETZT!“' },
    { zeit: 25 * 60 + 30, ort: 'disko', glaeser: 3, getraenk: 'kurzer', titel: 'Kehraus', regel: 'finale',
      ausruf: 'Kehraus. Danach zählt nur noch, wer noch steht. Beim Kehraus wird ned beschissen.' }
  ];
  // Finale: Gläser hängen von der Teamstimmung beim Ausruf ab.
  function finaleGlaeser(team) {
    if (team >= TEAM_MAX) return { kurz: 3, pils: 0, name: 'Ehrenrunde' };
    if (team >= 2) return { kurz: 3, pils: 1, name: 'Pflicht' };
    return { kurz: 4, pils: 0, name: 'Strafrunde, Heilandsack' };
  }
  var FINALE_KEIN_TAUSCH = 'Beim Kehraus wird ned beschissen.';
  var TAUFE_TEXT = 'Probst … steht auf. Bierdeckel als Ausweis, Kirschwasser als Weihwasser. Willkommen bei Press11.';
  var ROULETTE_SLOTS = ['links', 'mitte', 'rechts'];

  function erstelle() {
    var anw = {};
    Saufi.Charaktere.LISTE.forEach(function (c) { if (c.rolle === 'anwaerter') anw[c.id] = c.fortschritt; });
    return {
      runden: PLAN.map(function (p) { return { zeit: p.zeit, ort: p.ort, glaeser: p.glaeser, getraenk: p.getraenk, titel: p.titel || '', ausruf: p.ausruf || '', regel: p.regel || '', status: 'offen', rest: p.glaeser, getauscht: 0, erwischt: false, puenktlich: false, pils: 0 }; }),
      team: TEAM_START, anwaerter: anw, aufgenommen: {}, geschafft: 0, freiGlas: 0
    };
  }
  function aktive(rs) { for (var i = 0; i < rs.runden.length; i++) if (rs.runden[i].status === 'aktiv') return rs.runden[i]; return null; }
  function aktiveIndex(rs) { for (var i = 0; i < rs.runden.length; i++) if (rs.runden[i].status === 'aktiv') return i; return -1; }
  // Die naechste Runde, die noch kommt oder gerade laeuft
  function naechste(rs) { for (var i = 0; i < rs.runden.length; i++) { var s = rs.runden[i].status; if (s === 'offen' || s === 'warnung' || s === 'aktiv') return rs.runden[i]; } return null; }

  function teamAendern(rs, d) { rs.team = Math.max(0, Math.min(TEAM_MAX, rs.team + d)); return rs.team; }
  function verloren(rs) { return rs.team <= 0; }

  // Beim Ausruf: Finale setzt die Gläser nach Team, ein gewonnenes Freiglas (Kings) wird eingelöst.
  function beimAusruf(rs, r) {
    var out = {};
    if (r.regel === 'finale' && r.rest === r.glaeser) {
      var f = finaleGlaeser(rs.team);
      r.glaeser = f.kurz + f.pils; r.rest = r.glaeser; r.pils = f.pils; r.finaleName = f.name;
      out.finale = f;
    }
    if (rs.freiGlas > 0 && r.rest > 1) { r.rest -= 1; rs.freiGlas -= 1; out.freiGlas = 1; }
    return out;
  }
  // Zeit fortschreiben. Rueckgabe: Ereignisse { typ: 'warnung'|'ausruf'|'verpasst', index, runde, effekt? }
  function tick(rs, minute) {
    var ev = [];
    for (var i = 0; i < rs.runden.length; i++) {
      var r = rs.runden[i];
      if (r.status === 'offen' && minute >= r.zeit - VORLAUF_MIN && minute < r.zeit) { r.status = 'warnung'; ev.push({ typ: 'warnung', index: i, runde: r }); }
      if ((r.status === 'offen' || r.status === 'warnung') && minute >= r.zeit) {
        if (minute >= r.zeit + FRIST_MIN) { r.status = 'aktiv'; } else { r.status = 'aktiv'; var extra = beimAusruf(rs, r); ev.push({ typ: 'ausruf', index: i, runde: r, finale: extra.finale, freiGlas: extra.freiGlas }); }
      }
      if (r.status === 'aktiv' && minute >= r.zeit + FRIST_MIN) {
        r.status = 'verpasst';
        teamAendern(rs, -1);
        ev.push({ typ: 'verpasst', index: i, runde: r, effekt: { team: -1, stand: -STRAFE_STAND, punkte: -100 } });
      }
    }
    return ev;
  }

  function erfolg(rs, r, minute) {
    r.status = 'erledigt'; r.puenktlich = minute <= r.zeit + FRIST_MIN / 2;
    teamAendern(rs, 1); rs.geschafft += 1;
    var neu = fortschritt(rs);
    return { team: 1, punkte: 100 + (r.puenktlich ? 50 : 0), aufgenommen: neu };
  }
  // Anwaerter-Fortschritt je erfolgreicher Runde. Aufnahme genau einmal bei 100 %.
  function fortschritt(rs) {
    var neu = [];
    Saufi.Charaktere.LISTE.forEach(function (c) {
      if (c.rolle !== 'anwaerter' || rs.aufgenommen[c.id]) return;
      rs.anwaerter[c.id] = Math.min(100, rs.anwaerter[c.id] + c.fortschrittProRunde);
      if (rs.anwaerter[c.id] >= 100) { rs.aufgenommen[c.id] = true; neu.push(c.id); teamAendern(rs, 1); }
    });
    return neu;
  }
  function peinlich(rs, id, delta) {
    if (rs.anwaerter[id] === undefined || rs.aufgenommen[id]) return;
    rs.anwaerter[id] = Math.max(0, rs.anwaerter[id] + delta);
  }

  // Der Spieler trinkt alle verbleibenden Glaeser.
  function trinke(rs, r, minute) {
    var glaeser = r.rest; r.rest = 0;
    var e = erfolg(rs, r, minute); e.glaeser = glaeser; return e;
  }
  // Ein Glas heimlich gegen Alkoholfrei tauschen. cheats = Saufi.Cheats-Zustand.
  function tausche(rs, r, cheats, rng, minute, probstDa) {
    if (r && r.regel === 'finale') return { erlaubt: false, finale: true, text: FINALE_KEIN_TAUSCH };
    var t = Saufi.Cheats.tausche(cheats, rng, minute, probstDa);
    if (!t.erlaubt) return { erlaubt: false };
    r.getauscht += 1;
    if (t.erwischt) {
      var nachtrunk = r.rest * 2;           // Pflichtrunde nachtraeglich: doppeltes Getraenk fuer jedes uebrige Glas
      r.rest = 0; r.erwischt = true; r.status = 'erledigt';
      teamAendern(rs, -2);
      anwaerterIds().forEach(function (id) { peinlich(rs, id, -15); });
      return { erlaubt: true, erwischt: true, nachtrunk: nachtrunk, team: -2, punkte: -150 };
    }
    r.rest -= 1;
    if (r.rest <= 0) { var e = erfolg(rs, r, minute); e.erlaubt = true; e.erwischt = false; e.fertig = true; return e; }
    return { erlaubt: true, erwischt: false, fertig: false, rest: r.rest };
  }
  function anwaerterIds() {
    return Saufi.Charaktere.LISTE.filter(function (c) { return c.rolle === 'anwaerter'; }).map(function (c) { return c.id; });
  }
  // Runde 3: Bierdeckel-Gericht. Einmal pro Runde, vor dem ersten Glas. Sieg schiebt ein Glas an den Verlierer, Niederlage bringt eins dazu.
  function duellMoeglich(r) { return !!(r && r.regel === 'duell' && r.status === 'aktiv' && !r.duell && r.rest === r.glaeser && r.getauscht === 0); }
  function duell(rs, r, sieg, minute) {
    if (!duellMoeglich(r)) return null;
    r.duell = sieg ? 'sieg' : 'niederlage';
    if (sieg) {
      r.rest -= 1;
      if (r.rest <= 0) { var e = erfolg(rs, r, minute); e.sieg = true; e.fertig = true; e.rest = 0; return e; }
      return { sieg: true, rest: r.rest, punkte: 40, text: 'Duell gewonnen. Ein Pils wandert zu Stöckle.' };
    }
    r.rest += 1;
    return { sieg: false, rest: r.rest, punkte: 0, text: 'Duell verloren. Stöckle schiebt dir sein Pils rüber.' };
  }
  // Ein Glas ohne Risiko weniger (glas_verwechselt während der Runde). Leert es die Runde, zählt sie als erledigt.
  function freiesGlas(rs, r, minute) {
    if (!r || r.status !== 'aktiv' || r.rest <= 0) return null;
    r.rest -= 1;
    if (r.rest <= 0) { var e = erfolg(rs, r, minute); e.fertig = true; e.rest = 0; return e; }
    return { fertig: false, rest: r.rest };
  }
  // Runde 6: Roulette-Kurzer. Drei Gläser, eins ist Feinstaub-Wasser. Einmal pro Finale, vor dem ersten Glas.
  function rouletteMoeglich(r) { return !!(r && r.regel === 'finale' && r.status === 'aktiv' && !r.roulette && r.rest >= 1); }
  function roulette(rs, r, wahl, rng, minute) {
    if (!rouletteMoeglich(r)) return null;
    var idx = ROULETTE_SLOTS.indexOf(wahl); if (idx < 0) idx = 0;
    var u = rng && rng.next ? rng.next() : 0;
    var wasserSlot = Math.min(2, Math.floor(u * 3));
    var wasser = idx === wasserSlot;
    r.roulette = { wahl: ROULETTE_SLOTS[idx], wasser: ROULETTE_SLOTS[wasserSlot], glueck: wasser };
    var kurz = r.rest - (r.pils || 0);
    r.rest -= 1;
    var getrunken = wasser ? null : (kurz > 0 ? r.getraenk : 'pils');
    if (!wasser && kurz <= 0) r.pils = Math.max(0, (r.pils || 0) - 1);
    var out = { wasser: wasser, wasserSlot: ROULETTE_SLOTS[wasserSlot], wahl: ROULETTE_SLOTS[idx], getrunken: getrunken, rest: r.rest, punkte: wasser ? 20 : 30 };
    if (r.rest <= 0) { var e = erfolg(rs, r, minute); out.fertig = true; out.erfolg = e; }
    return out;
  }
  function ablehnen(rs, r) {
    r.status = 'abgelehnt'; r.rest = 0;
    teamAendern(rs, -1);
    return { team: -1, stand: -STRAFE_STAND, punkte: -100 };
  }

  Saufi.Runden = {
    finaleGlaeser: finaleGlaeser, FINALE_KEIN_TAUSCH: FINALE_KEIN_TAUSCH, TAUFE_TEXT: TAUFE_TEXT, ROULETTE_SLOTS: ROULETTE_SLOTS,
    duell: duell, duellMoeglich: duellMoeglich, roulette: roulette, rouletteMoeglich: rouletteMoeglich, freiesGlas: freiesGlas, anwaerterIds: anwaerterIds,
    PLAN: PLAN, VORLAUF_MIN: VORLAUF_MIN, FRIST_MIN: FRIST_MIN, TEAM_START: TEAM_START, TEAM_MAX: TEAM_MAX, STRAFE_STAND: STRAFE_STAND,
    erstelle: erstelle, aktive: aktive, aktiveIndex: aktiveIndex, naechste: naechste, teamAendern: teamAendern, verloren: verloren,
    tick: tick, trinke: trinke, tausche: tausche, ablehnen: ablehnen, fortschritt: fortschritt, peinlich: peinlich
  };
})(globalThis);
