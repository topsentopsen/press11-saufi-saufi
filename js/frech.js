/* v15/v20: Running Gag nur als Anwärter-Neckerei (noch kein Press11, mehr Gas). Voller Name nur in dieser Neckerei. Eigener Zaehler, kein rng. */
(function (g) {
  'use strict';
  var Saufi = g.Saufi = g.Saufi || {};

  var RAPHI = [
    'Probst, noch Anwärter. Gib mehr Gas!',
    'Probst, kein Press11. Noch Anwärter.',
    'Probst, streng dich an, dann klappts mit Press11.',
    'Probst, Aufnahmeprüfung. Mehr Einsatz!',
    'Press11? Probst, du bist nur Anwärter.',
    'Probst, ohne Fleiß kein Press11-Ausweis.',
    'Probst, noch kein Mitglied. Schieb mehr!',
    'Probst bleibt Anwärter, bis er Gas gibt.'
  ];
  var FRECH = [
    'Probst, du Arschloch!',
    'Wer hat schon wieder mein Pils getrunken?',
    'Schwinki, du Lauch, lauf schneller!',
    'Stöckle, du Schwabenpfeife!',
    'Himmelsbach, halt die Klappe und trink.',
    'Schwickendorf, gib eine Runde aus!',
    'Bundschuh, deine Schuhe sind hässlich.',
    'Siebold, du Schnarchnase!',
    'Tobias, du alter Sack!',
    'Ritzi, du Knallkopf!'
  ];

  // v0.38: situative Pöbelei bei Fehlversuchen im Minispiel. {name} = Name der Spielfigur.
  var MINISPIEL = {
    prost: ['{name}, du Lauch, des war a Fehlstart!', 'Erst lesen, dann drücken, {name}!'],
    deckel: ['{name}, mit dene Händ flippt koiner en Deckel.', 'Deckel am Boden. Kehrwoche für {name}!'],
    krug: ['{name}, Maßkrug halten, ned streicheln!', 'Des hält mei Oma länger, {name}.'],
    dampfhammer: ['Aus em Takt, {name}! Hammer weg!', '{name} haut daneben. Der Tisch lacht.'],
    sinnlos: ['Sinnlos, {name}. Wie S21.', 'Warum? Darum, {name}.'],
    rhytmus: ['Schäumt über! {name}, gib her, Bua.', '{name}, a Pils braucht Zeit!'],
    kings: ['{name} kennt die Kehrwoche ned. Trink!', 'Karte verpennt, {name}.'],
    flunky: ['{name} wirft wie a Kehrbesen.', 'Daneben, {name}! Bundschuh rennt schon.'],
    shottrain: ['{name}, des war koin Zug, des war a Bummelbahn.'],
    alle: ['Heilandsack, {name}, des war nix.', '{name}, des üben mir nomal.']
  };
  function minispielZeile(mgId, name, n) {
    var pool = MINISPIEL[mgId] || MINISPIEL.alle;
    var z = pool[(n | 0) % pool.length];
    return z.split('{name}').join(name || 'Du');
  }
  // Sprecher für die Pöbelei: anwesender NPC, steht, ohne Blase, nicht Tobi (redet nur Elon), nicht die Spielfigur selbst.
  function fehlversuch(npcs, ort, mgId, spielerName, n) {
    var kand = (npcs || []).filter(function (q) {
      return q.aktiv && !q.liegt && q.karteId === ort && !q.blase && q.id !== 'tobi' && !(q.char && q.char.name === spielerName);
    });
    if (!kand.length) return null;
    var wer = kand[(n | 0) % kand.length];
    return { npc: wer, text: minispielZeile(mgId, spielerName, n) };
  }

  function intervall(n) { return 18 + (((n | 0) * 5) % 13); }

  // Liefert {text, art} abwechselnd: gerade n Raphi-Gag, ungerade frech
  function naechster(state) {
    state.n = (state.n | 0) + 1;
    if (state.n % 2 === 1) { var i = state.r | 0; state.r = i + 1; return { art: 'raphi', text: RAPHI[i % RAPHI.length] }; }
    var j = ((state.f | 0) * 3) % FRECH.length; state.f = (state.f | 0) + 1;
    return { art: 'frech', text: FRECH[j] };
  }

  // Sprecher waehlen: aktiver NPC am Ort, nicht liegend, ohne Blase; Raphi-Gag nie von Raphael, Probst beleidigt sich nicht selbst
  function sprecher(npcs, ort, eintrag, k) {
    if (npcs.filter(function (n) { return n.blase; }).length >= 2) return null;   // Zwei-Blasen-Limit wie NPCs.sprechen
    var kand = npcs.filter(function (n) {
      if (!n.aktiv || n.liegt || n.karteId !== ort || n.blase) return false;
      if (n.id === 'tobi') return false;   // Tobi redet nur Elon, nie Gag oder Frech
      if (eintrag.art === 'raphi' && n.id === 'raphael') return false;
      if (eintrag.art === 'frech' && n.char && n.char.name && eintrag.text.indexOf(n.char.name) === 0) return false;
      return true;
    });
    if (!kand.length) return null;
    return kand[(k | 0) % kand.length];
  }

  function vorschau(state) { var c = { n: state.n, r: state.r, f: state.f }; return naechster(c); }

  Saufi.Frech = { MINISPIEL: MINISPIEL, minispielZeile: minispielZeile, fehlversuch: fehlversuch, vorschau: vorschau, RAPHI: RAPHI, FRECH: FRECH, intervall: intervall, naechster: naechster, sprecher: sprecher };
})(globalThis);
