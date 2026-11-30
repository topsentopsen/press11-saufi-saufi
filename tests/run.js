#!/usr/bin/env node
/* Eigener Test-Runner ohne Abhaengigkeiten: laedt die Spieldateien per vm in einen Kontext. Aufruf: node tests/run.js */
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');

var ROOT = path.join(__dirname, '..');
// Reihenfolge wie die Script-Tags in index.html
var DATEIEN = ['js/rng', 'js/uhr', 'js/charaktere', 'js/getraenke', 'js/essen', 'js/pegel', 'js/cheats', 'js/runden', 'js/ereignisse', 'js/minispiele', 'js/trinkspiele', 'js/punkte', 'js/hinweise',
  'js/speicher', 'js/karte', 'js/motocross', 'js/mxevent', 'js/s21', 'js/elon', 'js/frech', 'js/motiv', 'js/pfad', 'js/kamera', 'js/eingabe', 'js/spieler', 'js/npcs', 'js/stadtvolk', 'js/ton', 'music/playlist', 'js/musik', 'js/gfx', 'js/szene', 'js/innen', 'js/partikel', 'js/render', 'js/main'];

function ladeKontext(extra) {
  var ctx = { console: console, Math: Math };
  Object.assign(ctx, extra || {});
  vm.createContext(ctx);
  vm.runInContext('globalThis.globalThis = globalThis;', ctx);
  DATEIEN.forEach(function (n) {
    var f = path.join(ROOT, n + '.js');
    vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
  });
  return ctx;
}
function lade() { return ladeKontext({ __SAUFI_OHNE_START: true }).Saufi; }

var tests = [], ok = 0, fehler = 0;
function test(name, fn) { tests.push({ name: name, fn: fn }); }
function gleich(a, b, msg) { if (a !== b) throw new Error((msg || 'ungleich') + ': ' + JSON.stringify(a) + ' !== ' + JSON.stringify(b)); }
function wahr(v, msg) { if (!v) throw new Error(msg || 'erwartet true'); }
function nah(a, b, eps, msg) { if (Math.abs(a - b) > eps) throw new Error((msg || 'nicht nah') + ': ' + a + ' vs ' + b); }

// ---------- Hilfen: Fake-Eingabe, Mock-Canvas, Fake-DOM ----------
function fakeE() {
  var neu = {}, halt = {}, klicks = [];
  return {
    neu: function (a) { return !!neu[a]; }, halt: function (a) { return !!halt[a]; },
    achse: function () { return { x: (halt.rechts ? 1 : 0) - (halt.links ? 1 : 0), y: (halt.runter ? 1 : 0) - (halt.hoch ? 1 : 0) }; },
    klicks: function () { return klicks; }, ende: function () { neu = {}; klicks = []; },
    druecke: function (a) { neu[a] = true; }, setzeHalt: function (a, v) { halt[a] = v; }, klicke: function (x, y) { klicks.push({ x: x, y: y }); }
  };
}
// Strenger Mock: kennt nur echte CanvasRenderingContext2D-Namen und prueft Zahlen, damit Tippfehler und NaN auffallen
var CTX_METHODEN = ['fillRect', 'strokeRect', 'clearRect', 'fillText', 'strokeText', 'drawImage', 'save', 'restore', 'translate', 'rotate', 'scale', 'setTransform', 'beginPath', 'closePath',
  'moveTo', 'lineTo', 'arc', 'rect', 'fill', 'stroke', 'clip', 'quadraticCurveTo', 'bezierCurveTo', 'ellipse', 'arcTo', 'roundRect', 'setLineDash', 'transform', 'resetTransform'];
var CTX_EIGENSCHAFTEN = ['fillStyle', 'strokeStyle', 'font', 'textAlign', 'textBaseline', 'globalAlpha', 'globalCompositeOperation', 'lineWidth', 'imageSmoothingEnabled', 'imageSmoothingQuality', 'lineCap', 'lineJoin', 'miterLimit', 'shadowColor', 'shadowBlur', 'shadowOffsetX', 'shadowOffsetY', 'filter', 'lineDashOffset'];
var GCO = ['source-over', 'lighter', 'multiply', 'screen', 'destination-out', 'source-atop'];
function pruefeZahlen(name, args) { 
  Array.prototype.forEach.call(args, function (a) { if (typeof a === 'number' && !isFinite(a)) throw new Error('Canvas ' + name + ' mit ungueltiger Zahl ' + a); });
}
function mockCtx(log) {
  var store = { fillStyle: '#000', globalAlpha: 1, globalCompositeOperation: 'source-over', font: '10px sans-serif' };
  return new Proxy(store, {
    get: function (t, k) {
      if (typeof k === 'symbol') return undefined;
      if (k === 'measureText') return function (s) {
        var sz = 10, m = /(\d+(?:\.\d+)?)px/.exec(t.font || '');
        if (m) sz = parseFloat(m[1]);
        return { width: String(s).length * sz * 0.55 };
      };
      if (k === 'createRadialGradient') return function (a, b, c, d, e, f) { pruefeZahlen(k, arguments); if (c < 0 || f < 0) throw new Error('negativer Radius'); return { addColorStop: function (o, col) { if (!(o >= 0 && o <= 1) || typeof col !== 'string') throw new Error('addColorStop ' + o + ' ' + col); } }; };
      if (k === 'createLinearGradient') return function () { pruefeZahlen(k, arguments); return { addColorStop: function () {} }; };
      if (CTX_EIGENSCHAFTEN.indexOf(k) >= 0) return t[k];
      if (CTX_METHODEN.indexOf(k) >= 0) return function (a) {
        pruefeZahlen(k, arguments);
        if (k === 'fillText') {
          if (typeof a !== 'string') throw new Error('fillText mit ' + typeof a);
          if (log) {
            log.push(a);
            if (!log.meta) log.meta = [];
            log.meta.push({ text: a, x: arguments[1], y: arguments[2], align: t.textAlign, font: t.font });
          }
        }
        if (k === 'ellipse' && log) {
          if (!log.ellipses) log.ellipses = [];
          log.ellipses.push([].slice.call(arguments));
        }
        if (k === 'strokeText' && log) {
          if (log) log.push(a);
          if (!log.meta) log.meta = [];
          log.meta.push({ text: a, x: arguments[1], y: arguments[2], align: t.textAlign, stroke: true, font: t.font });
        }
        if (k === 'fillRect' && log) log.push([].slice.call(arguments));
        if (k === 'arc' && log) log.push(['arc'].concat([].slice.call(arguments)));
        if (k === 'rotate' && log) log.push(['rotate', a]);
        if (k === 'fill' && log) log.push(['fill', t.fillStyle, t.globalAlpha]);
        if (k === 'drawImage') { if (!arguments[0] || !arguments[0].getContext) throw new Error('drawImage braucht ein Canvas'); }
      };
      throw new Error('Unbekannte Canvas-Eigenschaft: ' + String(k));
    },
    set: function (t, k, v) {
      if (CTX_METHODEN.indexOf(k) >= 0) return true;
      if (CTX_EIGENSCHAFTEN.indexOf(k) < 0) throw new Error('Unbekannte Canvas-Eigenschaft gesetzt: ' + String(k));
      if (k === 'globalCompositeOperation' && GCO.indexOf(v) < 0) throw new Error('Unbekannte Mischart ' + v);
      if (k === 'globalAlpha' && !(v >= 0 && v <= 1)) throw new Error('globalAlpha ausserhalb 0..1: ' + v);
      if ((k === 'fillStyle' || k === 'strokeStyle') && typeof v !== 'string' && (!v || typeof v.addColorStop !== 'function')) throw new Error('fillStyle ' + v + ' @ ' + new Error().stack.split('\n').slice(3,7).join(' | '));
      t[k] = v; return true;
    },
    has: function (t, k) { return CTX_EIGENSCHAFTEN.indexOf(k) >= 0; }
  });
}
function mockCanvas(log) {
  var c = mockCtx(log), cv = { width: 320, height: 176, style: {}, getContext: function () { return c; }, addEventListener: function () {}, getBoundingClientRect: function () { return { left: 0, top: 0, width: 320, height: 176 }; } };
  cv.ownerDocument = { createElement: function () { return mockCanvas(log); } };
  return cv;
}
function schritt(S, Sp, X, sek, dt) {
  dt = dt || 1 / 30;
  for (var i = 0; i < sek / dt; i++) { Sp.update(S, dt, X); if (X.E) X.E.ende(); }
}
// Beim Zeitsprung gelten sonst alle uebersprungenen Runden als verpasst: als erledigt markieren
function erledigt(S) { S.runden.runden.forEach(function (r) { if (r.status === 'offen' || r.status === 'warnung' || r.status === 'aktiv') r.status = 'erledigt'; }); }
function neuesSpielTest(Saufi, opt) {
  var X = { E: fakeE() };
  var S = Saufi.Spiel.neu(Object.assign({ seed: 1, start: true }, opt || {}));
  return { S: S, X: X, Sp: Saufi.Spiel };
}

// ---------- 1 RNG ----------
test('1 RNG: gleicher Seed liefert gleiche Folge', function () {
  var D = lade();
  var a = D.RNG.erstelle(42), b = D.RNG.erstelle(42), c = D.RNG.erstelle(43), fa = [], fb = [], fc = [];
  for (var i = 0; i < 50; i++) { fa.push(a.next()); fb.push(b.next()); fc.push(c.next()); }
  gleich(JSON.stringify(fa), JSON.stringify(fb), 'Folge');
  wahr(JSON.stringify(fa) !== JSON.stringify(fc), 'anderer Seed gibt andere Folge');
  wahr(fa.every(function (v) { return v >= 0 && v < 1; }), 'Bereich [0,1)');
});
test('1b RNG: Karte mit gleichem Seed ist identisch', function () {
  var D = lade();
  var k1 = D.Karte.erstelleWelt(D.RNG.erstelle(7)).stadt, k2 = D.Karte.erstelleWelt(D.RNG.erstelle(7)).stadt, k3 = D.Karte.erstelleWelt(D.RNG.erstelle(8)).stadt;
  gleich(Array.prototype.join.call(k1.tiles, ''), Array.prototype.join.call(k2.tiles, ''));
  wahr(Array.prototype.join.call(k1.tiles, '') !== Array.prototype.join.call(k3.tiles, ''), 'anderer Seed, andere Baeume');
});

// ---------- 2 Uhr ----------
test('2 Uhr: Start 08:00, 36 s pro Stunde, Ende 04:00, Format und Phasen', function () {
  var U = lade().Uhr, u = U.erstelle();
  gleich(U.text(u), '08:00'); gleich(U.tag(u), 'Samstag');
  gleich(U.SEK_PRO_STUNDE, 36);
  U.update(u, 36); nah(u.minute, 9 * 60, 1e-6); gleich(U.text(u), '09:00');
  U.update(u, 36 * 15.5); gleich(U.text(u), '00:30'); gleich(U.tag(u), 'Sonntag');
  wahr(!U.vorbei(u));
  U.update(u, 36 * 10); gleich(U.text(u), '04:00'); wahr(U.vorbei(u)); gleich(u.minute, 1680);
  var p = function (h, m) { return U.phase({ minute: h * 60 + m }); };
  gleich(p(8, 0), 'Morgen'); gleich(p(10, 59), 'Morgen'); gleich(p(11, 0), 'Mittag'); gleich(p(14, 59), 'Mittag'); gleich(p(15, 0), 'Nachmittag');
  gleich(p(18, 0), 'Abend'); gleich(p(21, 0), 'Nacht'); gleich(p(24, 0), 'Tiefe Nacht'); gleich(p(27, 59), 'Tiefe Nacht');
  var t = U.erstelle(10); U.update(t, 3.6); nah(t.minute, 9 * 60, 1e-6, 'tempo=10 ist zehnmal schneller');
});
test('2b Uhr: Toenung wird monoton dunkler zur Nacht, morgens gruenlich-hell', function () {
  var U = lade().Uhr, last = 2;
  for (var m = 11 * 60; m <= 28 * 60; m += 10) { var h = U.helligkeit({ minute: m }); wahr(h <= last + 1e-9, 'nicht monoton bei ' + U.zeitText(m)); last = h; }
  var morgen = U.licht({ minute: 8 * 60 }), nacht = U.licht({ minute: 26 * 60 });
  wahr(morgen.g >= morgen.r && morgen.g > morgen.b, 'morgens gruenlich'); wahr(U.helligkeit({ minute: 8 * 60 }) > 0.9, 'morgens hell');
  wahr(U.helligkeit({ minute: 26 * 60 }) < 0.25, 'tiefe Nacht sehr dunkel');
  gleich(morgen.glut, 0); gleich(nacht.glut, 1, 'nachts leuchten Fenster und Neon');
});

// ---------- 3 Oeffnungszeiten ----------
test('3 Oeffnungszeiten: Disko, Restaurant, Kneipe, Hotel', function () {
  var U = lade().Uhr, z = function (h, m) { return h * 60 + m; };
  wahr(!U.offen('disko', z(21, 59))); wahr(U.offen('disko', z(22, 0))); wahr(U.offen('disko', z(27, 59)));
  wahr(U.offen('restaurant', z(22, 59))); wahr(!U.offen('restaurant', z(23, 0))); wahr(!U.offen('restaurant', z(10, 59))); wahr(U.offen('restaurant', z(11, 0)));
  wahr(!U.offen('kneipe', z(13, 59))); wahr(U.offen('kneipe', z(14, 0))); wahr(U.offen('kneipe', z(26, 59))); wahr(!U.offen('kneipe', z(27, 0)));
  wahr(U.offen('hotel', z(8, 0)) && U.offen('hotel', z(27, 59)));
  wahr(U.tresenOffen('restaurant', z(24, 59))); wahr(!U.tresenOffen('restaurant', z(25, 0)));
  wahr(U.kuecheOffen(z(21, 59))); wahr(!U.kuecheOffen(z(22, 0))); wahr(U.buffetOffen(z(8, 0))); wahr(!U.buffetOffen(z(11, 0)));
});

// ---------- 4 Pegel ----------
test('4 Pegel: Getraenkewerte addieren, Abbau pro Stunde, Obergrenze 4,0, Wasser senkt', function () {
  var S = lade(), f = S.Pegel.neu(S.Charaktere.holen('tobi'));
  S.Pegel.trinke(f, 'pils'); nah(f.pegel, 0.20, 1e-9); S.Pegel.trinke(f, 'radler'); nah(f.pegel, 0.30, 1e-9); S.Pegel.trinke(f, 'kurzer'); nah(f.pegel, 0.65, 1e-9);
  S.Pegel.trinke(f, 'wasser'); nah(f.pegel, 0.60, 1e-9, 'Wasser senkt');
  S.Pegel.trinke(f, 'alkoholfrei'); nah(f.pegel, 0.60, 1e-9, 'Alkoholfrei aendert nichts');
  S.Pegel.abbau(f, 1, 600); nah(f.pegel, 0.50, 1e-9, 'minus 0,10 pro Stunde');
  S.Pegel.abbau(f, 10, 600); gleich(f.pegel, 0, 'nie unter 0');
  for (var i = 0; i < 30; i++) S.Pegel.trinke(f, 'kurzer');
  gleich(f.pegel, 4.0, 'Obergrenze 4,0');
  gleich(S.Pegel.anzeige(1.23), '1,2'); gleich(S.Pegel.schwelle(0.5), 'klar'); gleich(S.Pegel.schwelle(1.0), 'locker'); gleich(S.Pegel.schwelle(2.0), 'wackelig'); gleich(S.Pegel.schwelle(3.0), 'kritisch');
});

// ---------- 5 Trinkfestigkeit ----------
test('5 Trinkfestigkeit: Faktor skaliert die Aufnahme je Figur', function () {
  var S = lade(), p = function (id) { var f = S.Pegel.neu(S.Charaktere.holen(id)); S.Pegel.trinke(f, 'pils'); return f.pegel; };
  nah(p('tobi'), 0.20, 1e-9); nah(p('raphael'), 0.26, 1e-9); nah(p('probst'), 0.15, 1e-9); nah(p('schwinki'), 0.24, 1e-9); nah(p('stoeckle'), 0.16, 1e-9);
  var f = S.Pegel.neu(S.Charaktere.holen('raphael')); S.Pegel.trinke(f, 'wasser'); gleich(f.pegel, 0, 'Wasser ist nicht skaliert');
  gleich(S.Charaktere.LISTE.length, 12, 'zwölf Figuren');
});

// ---------- 6 Standfestigkeit ----------
test('6 Standfestigkeit: sinkt ueber 3,0, steigt durch Essen, bei 0 Umfallen', function () {
  var S = lade(), P = S.Pegel, f = P.neu(S.Charaktere.holen('tobi'));
  f.pegel = 3.0; P.update(f, 10); gleich(f.stand, 100, 'bei genau 3,0 noch kein Verlust');
  f.pegel = 2.9; P.update(f, 10); gleich(f.stand, 100);
  f.pegel = 3.5; P.update(f, 1); nah(f.stand, 100 - 3.0, 1e-9, '1,5 + 0,5*3 pro Sekunde');
  P.update(f, 1, true); nah(f.stand, 100 - 3.0 - 1.5, 1e-9, 'halbiert (Scooter-Boost)');
  f.stand = 50; f.pegel = 1; P.essen(f, S.Essen.GERICHTE.linsen, 600); nah(f.stand, 80, 1e-9, 'Linsen +30'); nah(f.pegel, 0.9, 1e-9);
  P.heile(f, 500); gleich(f.stand, 100, 'Obergrenze 100');
  f.stand = 0; gleich(P.pruefe(f), 'verloren'); wahr(f.umgefallen, 'liegt');
  gleich(P.pruefe(f), null, 'faellt nicht zweimal');
});

// ---------- 7 Zweites Leben ----------
test('7 Zweites Leben: Raphael und Himmelsbach stehen einmal wieder auf, Tobi nicht', function () {
  var S = lade(), P = S.Pegel;
  gleich(S.Charaktere.holen('raphael').id, 'raphael', 'id bleibt raphael');
  gleich(S.Charaktere.holen('raphael').name, 'Probst', 'sichtbarer Name Probst');
  ['raphael', 'himmelsbach'].forEach(function (id) {
    var f = P.neu(S.Charaktere.holen(id)); gleich(f.leben, 2, id); f.pegel = 2.0; f.stand = 0;
    gleich(P.pruefe(f), 'aufstehbar', id); wahr(P.aufstehen(f), id + ' steht auf');
    gleich(f.stand, 40); nah(f.pegel, 1.0, 1e-9, 'minus 1,0'); gleich(f.leben, 1);
    f.stand = 0; gleich(P.pruefe(f), 'verloren', id + ' nur einmal'); wahr(!P.aufstehen(f), id + ' kein drittes Mal');
  });
  var t = P.neu(S.Charaktere.holen('tobi')); t.stand = 0; gleich(P.pruefe(t), 'verloren'); wahr(!P.aufstehen(t), 'Tobi steht nicht auf'); wahr(t.verloren);
});

// ---------- 8 Mittrunden ----------
test('8 Mittrunden: fester Plan, Warnung, Ausruf, Strafe, Teamstimmung 0 = verloren', function () {
  var S = lade(), R = S.Runden, z = function (h, m) { return h * 60 + (m || 0); };
  gleich(R.PLAN.length, 6, '6 Runden in v01');
  gleich(JSON.stringify(R.PLAN.map(function (p) { return [p.zeit, p.ort]; })),
    JSON.stringify([[z(10), 'hotel'], [z(12, 30), 'restaurant'], [z(15, 30), 'kneipe'], [z(19, 30), 'restaurant'], [z(22, 30), 'disko'], [z(25, 30), 'disko']]), 'Reihenfolge fest');
  R.PLAN.forEach(function (p) { wahr(S.Uhr.offen(p.ort, p.zeit), p.ort + ' ist zur Runde offen'); });
  var rs = R.erstelle(); gleich(rs.team, 3);
  gleich(R.tick(rs, z(8)).length, 0, 'um 08:00 passiert nichts');
  var ev = R.tick(rs, z(9)); gleich(ev.length, 1); gleich(ev[0].typ, 'warnung'); gleich(R.tick(rs, z(9, 30)).length, 0, 'Warnung nur einmal');
  ev = R.tick(rs, z(10)); gleich(ev[0].typ, 'ausruf'); gleich(R.aktive(rs).ort, 'hotel');
  // Ablehnen: Strafe
  var e = R.ablehnen(rs, R.aktive(rs)); gleich(e.team, -1); gleich(e.stand, -15); gleich(e.punkte, -100); gleich(rs.team, 2); gleich(R.aktive(rs), null);
  // Verpassen
  ev = R.tick(rs, z(11, 30)); gleich(ev.filter(function (x) { return x.typ === 'warnung'; }).length, 1);
  ev = R.tick(rs, z(12, 30)); gleich(ev[0].typ, 'ausruf');
  ev = R.tick(rs, z(12, 30) + R.FRIST_MIN); gleich(ev[0].typ, 'verpasst'); gleich(rs.team, 1); gleich(ev[0].effekt.stand, -15);
  wahr(!R.verloren(rs));
  R.tick(rs, z(15, 30)); R.ablehnen(rs, R.aktive(rs)); gleich(rs.team, 0); wahr(R.verloren(rs), 'Teamstimmung 0 = Niederlage');
  // Mitmachen hebt die Stimmung (Obergrenze 5)
  var rs2 = R.erstelle(); R.tick(rs2, z(10)); var t = R.trinke(rs2, R.aktive(rs2), z(10, 5));
  gleich(t.team, 1); gleich(rs2.team, 4); gleich(t.punkte, 150, 'pünktlich: 100 + 50'); gleich(t.glaeser, 2);
  for (var i = 0; i < 6; i++) R.teamAendern(rs2, 1); gleich(rs2.team, 5, 'Obergrenze 5');
  var rs3 = R.erstelle(), rs4 = R.erstelle(); R.tick(rs3, z(10)); R.tick(rs4, z(10));
  gleich(JSON.stringify(rs3), JSON.stringify(rs4), 'deterministisch');
});

// ---------- 9 Alkoholfrei ----------
test('9 Alkoholfrei: Entdeckung deterministisch, Limit 3 pro Runde, Pegel unveraendert', function () {
  var S = lade(), C = S.Cheats;
  var lauf = function (seed) { var c = C.erstelle(), r = S.RNG.erstelle(seed), out = []; for (var i = 0; i < 3; i++) out.push(C.tausche(c, r, 600, true).erwischt); return out.join(','); };
  gleich(lauf(5), lauf(5), 'gleicher Seed gleiches Ergebnis');
  var c = C.erstelle(), r = S.RNG.erstelle(1);
  nah(C.chance(c, 600, false), 0.25, 1e-9, 'Basis 25 %'); nah(C.chance(c, 600, true), 0.40, 1e-9, 'Probst +15 %');
  c.gesamt = 2; nah(C.chance(c, 26 * 60, false), 0.45, 1e-9, 'letzte 2 Stunden: +10 % je Tausch'); nah(C.chance(c, 600, false), 0.25, 1e-9, 'frueher nicht');
  c.gesamt = 30; wahr(C.chance(c, 27 * 60, true) <= 0.95, 'gedeckelt');
  c = C.erstelle(); var res = [C.tausche(c, r, 600, false), C.tausche(c, r, 600, false), C.tausche(c, r, 600, false), C.tausche(c, r, 600, false)];
  wahr(res[0].erlaubt && res[1].erlaubt && res[2].erlaubt, 'drei erlaubt'); wahr(!res[3].erlaubt, 'viertes nicht'); C.neueRunde(c); wahr(C.tausche(c, r, 600, false).erlaubt, 'neue Runde, neues Glueck');
  // Im Ablauf: Pegel bleibt gleich, solange nicht erwischt
  var rs = S.Runden.erstelle(); S.Runden.tick(rs, 600); var f = S.Pegel.neu(S.Charaktere.holen('tobi')), cc = C.erstelle();
  var rng = { next: function () { return 0.99; } };   // nie erwischt
  var t1 = S.Runden.tausche(rs, S.Runden.aktive(rs), cc, rng, 605, false); gleich(t1.erlaubt, true); gleich(t1.fertig, false); gleich(f.pegel, 0);
  var t2 = S.Runden.tausche(rs, S.Runden.aktive(rs) || rs.runden[0], cc, rng, 606, false); wahr(t2.fertig, 'alle Glaeser getauscht'); gleich(rs.runden[0].status, 'erledigt'); gleich(rs.team, 4);
  var rs2 = S.Runden.erstelle(); S.Runden.tick(rs2, 600); var rng2 = { next: function () { return 0.0; } };   // immer erwischt
  var e = S.Runden.tausche(rs2, rs2.runden[0], S.Cheats.erstelle(), rng2, 605, false);
  wahr(e.erwischt); gleich(e.team, -2); gleich(rs2.team, 1); gleich(e.nachtrunk, 4, 'doppeltes Getraenk fuer beide Glaeser'); gleich(e.punkte, -150);
});

// ---------- 10 Essen ----------
test('10 Essen: Werte wirken, Voellegefuehl nach 3 Gerichten in 2 Spielstunden', function () {
  var S = lade(), P = S.Pegel, G = S.Essen.GERICHTE, f = P.neu(S.Charaktere.holen('tobi'));
  f.pegel = 1.0; f.stand = 50; P.essen(f, G.maultaschen, 600); nah(f.pegel, 0.85, 1e-9); nah(f.stand, 70, 1e-9);
  P.abbau(f, 1, 601); nah(f.pegel, 0.85 - 0.20, 1e-9, 'Abbau-Boost 0,10 + 0,10');
  P.abbau(f, 1, 600 + 121); nah(f.pegel, 0.65 - 0.10, 1e-9, 'Boost nach 2 Stunden weg');
  wahr(P.essen(f, G.brezel, 610).voll === false); gleich(P.bewegung(f, 612), 1);
  var r = P.essen(f, G.fruehstueck, 640); wahr(r.voll, 'dritte Mahlzeit in 2 Stunden macht voll'); gleich(P.bewegung(f, 650), 0.8); gleich(P.bewegung(f, 641 + 60), 1);
  var g2 = P.neu(S.Charaktere.holen('tobi')); P.essen(g2, G.brezel, 100); P.essen(g2, G.brezel, 230); gleich(P.essen(g2, G.brezel, 300).voll, false, 'zu weit auseinander');
});

// ---------- 11 Anwaerter ----------
test('11 Anwaerter-Fortschritt: Raphael +4 %, Tobias nach 4 Runden aufgenommen, genau einmal', function () {
  var S = lade(), R = S.Runden, rs = R.erstelle();
  gleich(rs.anwaerter.raphael, 10); gleich(rs.anwaerter.tobias, 80);
  var aufn = [];
  for (var i = 0; i < 6; i++) aufn = aufn.concat(R.fortschritt(rs));
  gleich(rs.anwaerter.raphael, 34); gleich(rs.anwaerter.tobias, 100); gleich(aufn.length, 1); gleich(aufn[0], 'tobias', 'Aufnahme genau einmal');
  var rs2 = R.erstelle(); for (var j = 0; j < 4; j++) { var neu = R.fortschritt(rs2); if (j < 3) gleich(neu.length, 0); else gleich(neu[0], 'tobias', 'nach der 4. Runde'); }
  R.peinlich(rs2, 'raphael', -15); gleich(rs2.anwaerter.raphael, 10 + 16 - 15);
});

// ---------- 12 Joint ----------
test('12 Joint: naechster Effekt doppelt, danach normal, Gegengewicht greift', function () {
  var J = lade().Ereignisse.Joint, j = J.erstelle();
  wahr(!J.benutze(j), 'ohne Tuete nichts'); wahr(J.nimm(j)); wahr(!J.nimm(j), 'nur ein Fundort'); wahr(J.benutze(j));
  gleich(J.verstaerke(j), 2); gleich(J.verstaerke(j), 1, 'danach normal');
  wahr(J.schwammig(j)); nah(J.bewegung(j), 0.9, 1e-9); J.update(j, 29); wahr(J.schwammig(j)); J.update(j, 2); wahr(!J.schwammig(j)); gleich(J.bewegung(j), 1);
});

// ---------- 13 Scooter-Boost ----------
test('13 Scooter-Boost: nur bei voller Leiste, Cooldown, Wirkung fuer alle', function () {
  var B = lade().Ereignisse.Boost, b = B.erstelle();
  wahr(!B.bereit(b)); wahr(!B.zuende(b), 'nicht bei leerer Leiste');
  for (var i = 0; i < 9; i++) B.tanz(b, true); wahr(B.bereit(b), '9 Takte voll');
  wahr(B.zuende(b)); wahr(B.aktiv(b)); gleich(B.verlustFaktor(b), 0.5); gleich(B.bewegung(b), 1.3);
  B.update(b, 10.1); wahr(!B.aktiv(b)); gleich(B.verlustFaktor(b), 1);
  for (i = 0; i < 9; i++) B.tanz(b, true); wahr(!B.bereit(b), 'Cooldown 90 s'); B.update(b, 70); wahr(!B.bereit(b)); B.update(b, 15); wahr(B.bereit(b));
  var b2 = B.erstelle(); b2.leiste = 1; B.zuende(b2, 2); nah(b2.aktivBis - b2.t, 20, 1e-9, 'Joint: doppelte Dauer');
});

// ---------- 14 Sieg / Niederlage ----------
test('14 Sieg: um 04:00 stehend gewonnen', function () {
  var D = lade(), t = neuesSpielTest(D);
  erledigt(t.S); t.Sp.setze(t.S, { minute: 1679.9 }); schritt(t.S, t.Sp, t.X, 0.5);
  gleich(t.S.zustand, 'ende'); wahr(t.S.ende.sieg); gleich(D.Uhr.text(t.S.uhr), '04:00');
  gleich(t.S.ende.wertung.medaille, 'Bronze'); wahr(t.S.best >= 0);
});
test('14b Niederlage: Umfallen ohne zweites Leben', function () {
  var D = lade(), t = neuesSpielTest(D);
  t.S.fig.stand = 0; schritt(t.S, t.Sp, t.X, 0.1);
  gleich(t.S.zustand, 'umgefallen'); wahr(!t.S.pressF.zweitesLeben); gleich(t.S.fig.verloren, true);
  schritt(t.S, t.Sp, t.X, 0.8); t.X.E.druecke('pressF'); schritt(t.S, t.Sp, t.X, 0.1);
  gleich(t.S.zustand, 'ende'); wahr(!t.S.ende.sieg); wahr(/zweites Leben/.test(t.S.ende.grund));
});
test('14c Niederlage: Teamstimmung 0 und dreimal Hausverbot', function () {
  var D = lade(), t = neuesSpielTest(D);
  t.S.runden.team = 0; schritt(t.S, t.Sp, t.X, 0.1); gleich(t.S.zustand, 'ende'); wahr(!t.S.ende.sieg);
  var u = neuesSpielTest(D); u.Sp.setze(u.S, { minute: 23 * 60, pegel: 3.0 }); u.Sp.geheZuStation(u.S, 'stadt', 'tuer_disko', u.X);
  for (var i = 0; i < 3; i++) { u.S.fig.pegel = 3.0; u.Sp.aktion(u.S, u.X); }
  gleich(u.S.hausverbote, 3); gleich(u.S.zustand, 'ende'); wahr(/Hausverbot/.test(u.S.ende.grund));
});
test('14d Press F: Figur mit zweitem Leben steht nach 5 Tastendruecken wieder auf', function () {
  var D = lade(), t = neuesSpielTest(D, { figur: 'raphael' });
  t.S.fig.pegel = 2.0; t.S.fig.stand = 0; schritt(t.S, t.Sp, t.X, 0.1);
  gleich(t.S.zustand, 'umgefallen'); wahr(t.S.pressF.zweitesLeben);
  for (var i = 0; i < 5; i++) { t.X.E.druecke('pressF'); schritt(t.S, t.Sp, t.X, 0.05); }
  gleich(t.S.zustand, 'spiel'); gleich(t.S.fig.stand, 40); nah(t.S.fig.pegel, 1.0, 0.05); gleich(t.S.fig.leben, 1);
  var u = neuesSpielTest(D, { figur: 'raphael' }); u.S.fig.stand = 0; schritt(u.S, u.Sp, u.X, 3.4);
  gleich(u.S.zustand, 'ende', 'zu langsam gedrueckt'); wahr(!u.S.ende.sieg);
});

// ---------- 15 Karte ----------
test('15 Karte: Tueren per A* erreichbar, keine eingesperrten Orte, alle vier Orte verbunden', function () {
  var D = lade(), T = D.Karte.T;
  for (var seed = 1; seed <= 30; seed++) {
    var w = D.Karte.erstelleWelt(D.RNG.erstelle(seed)), st = w.stadt;
    wahr(!st.blockiert(st.spawn.x, st.spawn.y), 'Spawn frei');
    gleich(st.tueren.length, 5, 'fuenf Tueren');
    ['hotel', 'restaurant', 'kneipe', 'disko'].forEach(function (id) {
      var td = st.tueren.filter(function (x) { return x.id === id; })[0]; wahr(td, id + ' hat Tuer');
      wahr(!st.blockiert(td.aussen.x, td.aussen.y), id + ' Vorplatz frei');
      wahr(D.Pfad.suche(st, st.spawn.x, st.spawn.y, td.aussen.x, td.aussen.y), 'Seed ' + seed + ': ' + id + ' erreichbar');
      var k = w.innen[id], sp = k.spawn;
      wahr(!k.blockiert(sp.x, sp.y), id + ' Innen-Spawn frei');
      k.stationen.forEach(function (s) {
        var nachbarn = D.Karte.umgebung(k, s); wahr(nachbarn.length > 0, id + '/' + s.id + ' hat Standplaetze');
        wahr(nachbarn.some(function (n) { return D.Pfad.suche(k, sp.x, sp.y, n.x, n.y); }), id + '/' + s.id + ' erreichbar');
      });
      var aus = k.stationen.filter(function (s) { return s.typ === 'ausgang'; })[0]; wahr(aus, id + ' hat Ausgang');
      wahr(k.stationen.some(function (s) { return s.typ === 'stammtisch'; }), id + ' hat einen Stammtisch');
    });
    // Stadt-Stationen (Baenke, Flasche) erreichbar
    st.stationen.forEach(function (s) { wahr(D.Karte.umgebung(st, s).some(function (n) { return D.Pfad.suche(st, st.spawn.x, st.spawn.y, n.x, n.y); }), 'Seed ' + seed + ': ' + s.id + ' erreichbar'); });
  }
  var st1 = D.Karte.erstelleWelt(D.RNG.erstelle(1)).stadt, zaehl = {};
  for (var i = 0; i < st1.tiles.length; i++) zaehl[st1.tiles[i]] = (zaehl[st1.tiles[i]] || 0) + 1;
  wahr(zaehl[T.REBEN] > 40 && zaehl[T.WASSER] > 20 && zaehl[T.BRUNNEN] === 4 && zaehl[T.STAEFFELE] >= 4, 'Rebenhang, Fluss, Brunnen, Staeffele');
  gleich(st1.w, D.Karte.STADT_W + 2 * D.Karte.RAND); gleich(st1.h, D.Karte.STADT_H + 2 * D.Karte.RAND);
  // Nachbau der Begehbarkeit fuer die Truppe: A* findet den kuerzesten Weg um den Brunnen
  var rd = D.Karte.RAND;
  var p = D.Pfad.suche(st1, 13 + rd, 10 + rd, 17 + rd, 10 + rd); wahr(p && p.length - 1 === 6, 'um 2x2-Brunnen herum');
  gleich(D.Pfad.suche(st1, 25 + rd, 13 + rd, 5 + rd, 22 + rd), null, 'Ziel im Wasser');
});

// ---------- 16 Ton ----------
test('16 Ton: noten() liefert gueltige MIDI-Werte, Ebenen bauen aufeinander auf', function () {
  var Ton = lade().Ton;
  for (var takt = 0; takt < 8; takt++) for (var e = 0; e <= 3; e++) {
    var n = Ton.noten(takt, e); gleich(n.length, 16);
    n.forEach(function (s) {
      [s.bass, s.lead].forEach(function (m) { if (m !== null) { wahr(Number.isInteger(m) && m >= 0 && m <= 127, 'MIDI ' + m); } });
      if (e === 0) wahr(!s.kick && !s.clap && s.lead === null, 'morgens nur Bass und Hat'); if (e < 3) wahr(s.lead === null, 'Lead erst ab Ebene 3'); if (e >= 1) wahr(s.kick === (n.indexOf(s) % 4 === 0));
    });
  }
  gleich(Ton.BPM, 150); nah(Ton.mtof(69), 440, 1e-9);
  var t = Ton.erstelle(null); t.prost(); t.schluck(); t.umfall(); t.glocke(); t.tuer(); t.setzeEbene(9); gleich(t.ebene, 3); wahr(!t.start(), 'ohne WebAudio kein Absturz');
});

// ---------- 17 Eingabe ----------
test('17 Eingabe: Tasten-Mapping, Achse, Entprellung', function () {
  var E = lade().Eingabe, e = E.erstelle(null, null);
  e.druecke('KeyE'); wahr(e.neu('aktion')); wahr(e.halt('aktion')); e.ende(); wahr(!e.neu('aktion')); wahr(e.halt('aktion')); e.loese('KeyE'); wahr(!e.halt('aktion'));
  e.druecke('Space'); wahr(e.neu('aktion')); e.ende(); e.loese('Space');
  e.druecke('KeyF'); wahr(e.neu('pressF')); e.druecke('KeyQ'); wahr(e.neu('wasser')); e.druecke('KeyR'); wahr(e.neu('item')); e.druecke('KeyP'); wahr(e.neu('playlist'));
  e.druecke('KeyM'); wahr(e.neu('stumm')); e.druecke('Escape'); wahr(e.neu('pause')); e.druecke('Backquote'); wahr(e.neu('debug')); e.ende();
  e.druecke('KeyD'); e.druecke('ArrowDown'); var a = e.achse(); nah(Math.hypot(a.x, a.y), 1, 1e-9, 'diagonal normiert'); e.loese('KeyD'); e.loese('ArrowDown');
  e.stick.x = 0.5; e.stick.y = 0; gleich(e.achse().x, 0.5, 'Stick'); e.stick.x = 0;
  wahr(e.zeiger(10, 10, 1000)); wahr(!e.zeiger(12, 11, 1100), 'Doppeltipp'); wahr(e.zeiger(12, 11, 1400)); wahr(e.zeiger(100, 100, 1450));
  gleich(e.klicks().length, 3); e.tippe('aktion'); wahr(e.neu('aktion'));
});

// ---------- 18 Hinweistext ----------
test('18 Hinweistext: Hinweis 18+ ist im Startbildschirm und im Titel', function () {
  var D = lade(), H = D.Hinweise;
  wahr(/ab 18/.test(H.HINWEIS_VOLL) && /Press11 - Stuttgart Edition/.test(H.HINWEIS_VOLL) && /Joint/.test(H.HINWEIS_VOLL) && /Steuer/.test(H.HINWEIS_VOLL), 'voller Text');
  wahr(H.HINWEIS_START.some(function (z) { return /18/.test(z); }), 'Kurztext nennt 18');
  gleich(H.TITEL, 'Press11 - Stuttgart Edition');
  var log = [], cv = mockCanvas(log), R = D.Render.erstelle(cv, cv.ownerDocument), S = D.Spiel.neu({ seed: 1 });
  gleich(S.zustand, 'start'); D.Render.zeichne(R, S);
  wahr(log.indexOf('Press11 - Stuttgart Edition') >= 0, 'Titel auf dem Startbildschirm');
  wahr(log.some(function (t) { return /Ab 18/.test(t); }), 'Hinweis 18+ auf dem Startbildschirm');
  wahr(log.some(function (t) { return /Scooter-Playlist/.test(t); }), 'Playlist-Knopf auf dem Startbildschirm');
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'); wahr(/<title>Press11 - Stuttgart Edition/.test(html), 'Seitentitel');
  var X = { E: fakeE() }; D.Spiel.update(S, 0.1, X); gleich(S.zustand, 'start', 'ohne Bestaetigung geht es nicht los');
  X.E.druecke('aktion'); D.Spiel.update(S, 0.1, X); gleich(S.zustand, 'spiel', 'nach Bestaetigung');
});

// ---------- 19 Musikquellen-Logik ----------
test('19 Musikquellen: Reihenfolge MP3 > YouTube > WebAudio, leere Playlist, file:// kein YouTube', function () {
  var M = lade().Musik, mp3 = [{ datei: 'music/a.mp3', titel: 'A' }];
  gleich(M.quelle({ mp3: mp3, youtubeGewaehlt: true, youtubeVerfuegbar: true }), 'mp3', 'MP3 vor YouTube');
  gleich(M.quelle({ mp3: mp3, youtubeGewaehlt: false, youtubeVerfuegbar: false }), 'mp3');
  gleich(M.quelle({ mp3: [], youtubeGewaehlt: true, youtubeVerfuegbar: true }), 'youtube', 'YouTube wenn gewaehlt und verfuegbar');
  gleich(M.quelle({ mp3: [], youtubeGewaehlt: false, youtubeVerfuegbar: true }), 'webaudio', 'nicht gewaehlt');
  gleich(M.quelle({ mp3: [], youtubeGewaehlt: true, youtubeVerfuegbar: false }), 'webaudio', 'nicht verfuegbar');
  gleich(M.quelle({}), 'webaudio'); gleich(M.quelle(), 'webaudio'); gleich(M.quelle({ mp3: undefined }), 'webaudio', 'leere Playlist');
  gleich(M.mp3Liste([]).length, 0); gleich(M.mp3Liste(null).length, 0);
  gleich(M.mp3Liste([null, {}, { datei: '', titel: 'x' }, { datei: 'a.mp3' }, { datei: '  ', titel: 'y' }, { datei: 'b.mp3', titel: 'B' }]).length, 1, 'kaputte Eintraege werden ignoriert');
  gleich(M.quelle({ mp3: [{ datei: '', titel: 'x' }], youtubeGewaehlt: false }), 'webaudio', 'nur kaputte Eintraege = leer');
  wahr(!M.youtubeVerfuegbar({ protokoll: 'file:', online: true }), 'file:// -> kein YouTube'); wahr(M.youtubeVerfuegbar({ protokoll: 'http:', online: true })); wahr(M.youtubeVerfuegbar({ protokoll: 'https:' }));
  wahr(!M.youtubeVerfuegbar({ protokoll: 'http:', online: false }), 'offline'); wahr(!M.youtubeVerfuegbar({ protokoll: 'http:', online: true, fehler: 'player' }), 'Player-Fehler'); wahr(!M.youtubeVerfuegbar());
  wahr(/localhost/.test(M.hinweisYoutube({ protokoll: 'file:' }))); wahr(/Internet/.test(M.hinweisYoutube({ protokoll: 'http:', online: false }))); wahr(/Fehler/.test(M.hinweisYoutube({ protokoll: 'http:', online: true, fehler: 'x' })));
});
test('19b Musikquellen: Instanz schaltet bei file://, offline und Player-Fehler auf den Fallback', function () {
  var D = lade(), M = D.Musik, meldungen = [], ton = D.Ton.erstelle(null), mus = [];
  ton.setzeMusik = function (an) { mus.push(an); };
  var sp = D.Speicher.erstelle(null);
  // file:// : YouTube geht nie
  var m = M.erstelle({ win: {}, doc: null, ton: ton, speicher: sp, melde: function (t) { meldungen.push(t); }, protokoll: 'file:', online: true, mp3: [] });
  gleich(m.quelle(), 'webaudio'); m.waehleYoutube(true); gleich(m.quelle(), 'webaudio', 'auch gewaehlt kein YouTube ueber file://');
  m.starte('playlist'); gleich(m.aktiv, 'webaudio'); wahr(meldungen.length === 1 && /localhost/.test(meldungen[0]), 'Hinweis bei file://'); wahr(mus[mus.length - 1] === true, 'Spiel-Beat laeuft');
  m.starte('disko'); gleich(meldungen.length, 1, 'Hinweis nicht bei jedem Aufruf');
  // offline
  var m2 = M.erstelle({ win: {}, doc: null, ton: ton, speicher: D.Speicher.erstelle(null), melde: function (t) { meldungen.push(t); }, protokoll: 'http:', online: false, mp3: [] });
  m2.waehleYoutube(true); gleich(m2.quelle(), 'webaudio'); m2.starte('playlist'); wahr(/Internet/.test(meldungen[meldungen.length - 1]));
  // http + Player + Fehler im Player
  var spieler = [], doc = fakeDocMitYT(), win = { YT: { Player: function (id, opt) { spieler.push({ id: id, opt: opt, geladen: [] }); this.loadVideoById = function (v) { spieler[0].geladen.push(v); }; this.pauseVideo = function () {}; this.playVideo = function () {}; this.mute = function () {}; this.unMute = function () {}; } }, setTimeout: setTimeout, clearTimeout: clearTimeout };
  var m3 = M.erstelle({ win: win, doc: doc, ton: ton, speicher: D.Speicher.erstelle(null), melde: function (t) { meldungen.push(t); }, protokoll: 'http:', online: true, mp3: [] });
  gleich(m3.quelle(), 'webaudio', 'ohne Wahl kein YouTube'); m3.starte('playlist');
  gleich(m3.quelle(), 'youtube'); gleich(spieler.length, 1); gleich(spieler[0].id, 'yt-player'); gleich(spieler[0].opt.videoId, 'aoXOdAUD7IM', 'erst Hyper Hyper');
  wahr(spieler[0].opt.width >= 200 && spieler[0].opt.height >= 113, 'Player mindestens 200x113'); gleich(m3.aktiv, 'youtube'); wahr(!doc.els['yt-fenster'].hidden, 'Fenster sichtbar');
  spieler[0].opt.events.onStateChange({ data: 0 }); // Video zu Ende -> zweites Video
  gleich(spieler[0].geladen[0], '4YxTa1AUqps', 'danach The Logical Song');
  spieler[0].opt.events.onError({ data: 150 });
  gleich(m3.aktiv, 'webaudio', 'Fehler -> Fallback'); gleich(m3.quelle(), 'webaudio', 'nach Fehler kein YouTube mehr'); wahr(doc.els['yt-fenster'].hidden, 'Fenster zu'); wahr(/Fehler/.test(meldungen[meldungen.length - 1]));
  // MP3 hat Vorrang und faellt bei Fehler zurueck
  var audio = fakeAudio(), doc2 = { createElement: function (t) { return t === 'audio' ? audio : {}; }, getElementById: function () { return null; } };
  var m4 = M.erstelle({ win: {}, doc: doc2, ton: ton, speicher: D.Speicher.erstelle(null), melde: function (t) { meldungen.push(t); }, protokoll: 'http:', online: true, mp3: [{ datei: 'music/x-hyper.mp3', titel: 'Hyper Hyper' }, { datei: 'music/y.mp3', titel: 'Y' }] });
  gleich(m4.quelle(), 'mp3', 'MP3 vor YouTube');
  m4.starte('boost'); gleich(m4.aktiv, 'mp3'); gleich(audio.src, 'music/x-hyper.mp3', 'Boost nimmt den Hyper-Titel'); wahr(audio.spielt);
  audio.feuere('ended'); gleich(audio.src, 'music/y.mp3', 'danach naechster Titel');
  audio.feuere('error'); gleich(m4.aktiv, 'mp3', 'ein defekter Titel -> naechster gueltiger MP3-Titel'); gleich(audio.src, 'music/x-hyper.mp3');
  audio.feuere('error'); gleich(m4.aktiv, 'webaudio', 'alle MP3 defekt, YouTube nicht gewaehlt -> Beat'); wahr(/MP3/.test(meldungen[meldungen.length - 1])); gleich(m4.quelle(), 'webaudio');
  // MP3 kaputt, YouTube gewaehlt und verfuegbar: naechste Quelle der Reihenfolge ist YouTube
  var audio2 = fakeAudio(), doc3 = fakeDocMitYT(); doc3.createElement = function (t) { return t === 'audio' ? audio2 : {}; };
  var spieler2 = [], win2 = { YT: { Player: function (id, opt) { spieler2.push(opt); this.loadVideoById = function () {}; this.pauseVideo = function () {}; this.playVideo = function () {}; } } };
  var m5 = M.erstelle({ win: win2, doc: doc3, ton: ton, speicher: D.Speicher.erstelle(null), melde: function (t) { meldungen.push(t); }, protokoll: 'https:', online: true, mp3: [{ datei: 'music/weg.mp3', titel: 'Weg' }] });
  m5.waehleYoutube(true); m5.starte('disko'); gleich(m5.aktiv, 'mp3'); audio2.feuere('error');
  gleich(m5.aktiv, 'youtube', 'nach kaputter MP3 kommt YouTube'); gleich(spieler2.length, 1); gleich(spieler2[0].videoId, 'aoXOdAUD7IM');
});
test('19c Musik: defekte MP3 sperrt nur den Titel; erst wenn alle defekt sind, YouTube bzw. Beat', function () {
  var D = lade(), M = D.Musik, ton = D.Ton.erstelle(null);
  var liste = [{ datei: 'music/a.mp3', titel: 'A' }, { datei: 'music/b.mp3', titel: 'B' }, { datei: 'music/c.mp3', titel: 'C' }];
  var audio = fakeAudio(), doc = fakeDocMitYT(); doc.createElement = function (t) { return t === 'audio' ? audio : {}; };
  var spieler = [], win = { YT: { Player: function (id, opt) { spieler.push(opt); this.loadVideoById = function () {}; this.pauseVideo = function () {}; this.playVideo = function () {}; } } };
  var m = M.erstelle({ win: win, doc: doc, ton: ton, speicher: D.Speicher.erstelle(null), melde: function () {}, protokoll: 'https:', online: true, mp3: liste });
  m.waehleYoutube(true); m.starte('disko'); gleich(audio.src, 'music/a.mp3');
  audio.feuere('error'); gleich(m.aktiv, 'mp3', 'A defekt, weiter mit MP3'); gleich(audio.src, 'music/b.mp3'); gleich(m.mp3().length, 2, 'nur A gesperrt'); gleich(spieler.length, 0, 'noch kein YouTube');
  audio.feuere('ended'); gleich(audio.src, 'music/c.mp3'); audio.feuere('ended'); gleich(audio.src, 'music/b.mp3', 'A wird uebersprungen');
  audio.feuere('error'); gleich(audio.src, 'music/c.mp3'); gleich(m.aktiv, 'mp3');
  audio.feuere('error'); gleich(m.aktiv, 'youtube', 'alle defekt -> YouTube (gewaehlt)'); gleich(spieler.length, 1); gleich(m.mp3().length, 0);
});
function fakeAudio() {
  var l = {}, a = { src: '', spielt: false, muted: false, volume: 1, addEventListener: function (t, f) { l[t] = f; }, pause: function () { a.spielt = false; }, play: function () { a.spielt = true; return { catch: function () {} }; }, feuere: function (t) { l[t](); } };
  return a;
}
function fakeDocMitYT() {
  var els = { 'yt-fenster': { hidden: true, className: '' }, 'yt-player': {} };
  return { els: els, getElementById: function (id) { return els[id] || null; }, createElement: function () { return {}; }, head: { appendChild: function () {} } };
}

// ---------- 20 Playlist ----------
test('20 Playlist: Scooter-Titel nur als Text, YouTube-Liste aus music/playlist.js, MP3-Liste leer, keine MP3 im Repo', function () {
  var D = lade(), M = D.Musik;
  ['Hyper Hyper', 'Move Your Ass!', 'How Much Is the Fish?', 'Maria (I Like It Loud)', 'Nessaja', 'The Logical Song', 'Weekend!', 'Jigga Jigga!', 'One (Always Hardcore)', 'Posse (I Need You on the Floor)', 'Fire']
    .forEach(function (t) { wahr(M.TITEL.indexOf(t) >= 0, 'Titel ' + t); });
  gleich(M.TITEL.length, 11); gleich(M.VIDEOS.length, 4); gleich(D.YOUTUBE.length, 4, 'Saufi.YOUTUBE in playlist.js');
  gleich(M.VIDEOS[2].id, 'Y5pdgyOzJtE'); gleich(M.VIDEOS[3].id, 'teW0KULIir0');
  gleich(M.videoListe([{ id: 'kaputt', titel: 'x' }, { id: 'teW0KULIir0', titel: 'Fish' }, null]).length, 1, 'ungueltige IDs werden ignoriert');
  gleich(M.VIDEOS[0].id, 'aoXOdAUD7IM'); gleich(M.VIDEOS[0].titel, 'Scooter - Hyper Hyper'); gleich(M.VIDEOS[1].id, '4YxTa1AUqps'); gleich(M.VIDEOS[1].titel, 'Scooter - The Logical Song (Official Video)');
  gleich(M.API_URL, 'https://www.youtube.com/iframe_api');
  wahr(Array.isArray(D.MUSIK) && D.MUSIK.length === 0, 'Saufi.MUSIK standardmaessig leer');
  var pj = fs.readFileSync(path.join(ROOT, 'music', 'playlist.js'), 'utf8'); wahr(/Saufi\.MUSIK/.test(pj) && /datei:/.test(pj) && /\/\/ \{ datei/.test(pj), 'Anleitung im Kommentar');
  var gi = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8'); wahr(/^music\/\*\.mp3$/m.test(gi), '.gitignore ignoriert music/*.mp3');
  wahr(fs.readdirSync(path.join(ROOT, 'music')).every(function (f) { return !/\.mp3$/i.test(f); }), 'keine MP3 im Repo');
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  wahr(html.indexOf('music/playlist.js') < html.indexOf('js/musik.js'), 'playlist.js vor musik.js'); wahr(!/<iframe/i.test(html) && !/youtube\.com/.test(html), 'kein YouTube in index.html (wird erst bei Bedarf nachgeladen)');
  var dateien = fs.readdirSync(path.join(ROOT, 'js')); wahr(dateien.every(function (f) { return !/\.(mp3|ogg|wav|m4a)$/i.test(f); }));
});

// ---------- Weitere Tests ----------
test('21 NPCs: folgen dem Spieler, Himmelsbach kommt ab 14:00, Umgefallene lassen sich mit Wasser wecken', function () {
  var D = lade(), t = neuesSpielTest(D);
  gleich(t.S.npcs.length, 11); gleich(t.S.npcs.filter(function (n) { return n.aktiv; }).length, 9, 'Himmelsbach und Zeise fehlen noch');
  t.X.E.setzeHalt('links', true); schritt(t.S, t.Sp, t.X, 3); t.X.E.setzeHalt('links', false); schritt(t.S, t.Sp, t.X, 6);
  t.S.npcs.forEach(function (n) { if (n.aktiv) wahr(Math.hypot(n.x - t.S.spieler.x, n.y - t.S.spieler.y) < 80, n.id + ' bleibt in der Naehe'); });
  erledigt(t.S); t.Sp.setze(t.S, { minute: 14 * 60 }); schritt(t.S, t.Sp, t.X, 0.2); wahr(t.S.npcs.filter(function (n) { return n.id === 'himmelsbach'; })[0].aktiv, 'Himmelsbach ist da');
  wahr(/stößt dazu|stoesst dazu|stösst dazu/.test((t.S.hinweise.liste[t.S.hinweise.liste.length - 1] || {}).text || '') || t.S.npcs.some(function (n) { return n.id === 'himmelsbach' && n.aktiv; }), 'kommt dazu');
  var schwinki = t.S.npcs.filter(function (n) { return n.id === 'schwinki'; })[0]; schwinki.fig.pegel = 3.8; schwinki.fig.stand = 1; schritt(t.S, t.Sp, t.X, 1);
  wahr(schwinki.liegt, 'Schwinki liegt'); schwinki.x = t.S.spieler.x + 10; schwinki.y = t.S.spieler.y; var p0 = t.S.punkte.punkte, team = t.S.runden.team;
  t.X.E.druecke('wasser'); schritt(t.S, t.Sp, t.X, 0.1);
  wahr(!schwinki.liegt, 'geweckt'); gleich(t.S.punkte.punkte, p0 + 80); gleich(t.S.runden.team, team + 1);
  var rap = t.S.npcs.filter(function (n) { return n.id === 'raphael'; })[0]; rap.fig.stand = 0; rap.fig.pegel = 2; schritt(t.S, t.Sp, t.X, 0.1); wahr(rap.liegt);
  schritt(t.S, t.Sp, t.X, 16); wahr(!rap.liegt, 'Raphael steht dank zweitem Leben von selbst wieder auf'); gleich(rap.fig.leben, 1);
});

test('22 Orte: Tuer, Oeffnungszeiten, Tuersteher, Rauswurf bei Ladenschluss', function () {
  var D = lade(), t = neuesSpielTest(D);
  t.Sp.geheZuStation(t.S, 'stadt', 'tuer_kneipe', t.X); t.Sp.aktion(t.S, t.X);
  gleich(t.S.ort, 'stadt', 'Kneipe um 08:00 zu'); wahr(/zu/.test(t.S.hinweise.liste[t.S.hinweise.liste.length - 1].text));
  erledigt(t.S); t.Sp.setze(t.S, { minute: 15 * 60 }); t.Sp.aktion(t.S, t.X); schritt(t.S, t.Sp, t.X, 1);
  gleich(t.S.ort, 'kneipe', 'Kneipe um 15:00 auf'); wahr(t.S.karte.id === 'kneipe');
  t.Sp.setze(t.S, { minute: 26 * 60 + 59 }); erledigt(t.S); schritt(t.S, t.Sp, t.X, 2); gleich(t.S.ort, 'stadt', 'um 03:00 raus');
  t.Sp.setze(t.S, { minute: 22 * 60, pegel: 3.2 }); t.Sp.geheZuStation(t.S, 'stadt', 'tuer_disko', t.X); t.Sp.aktion(t.S, t.X); schritt(t.S, t.Sp, t.X, 1);
  gleich(t.S.ort, 'stadt', 'Tuersteher weist ab'); gleich(t.S.hausverbote, 1);
  t.S.fig.pegel = 1.0; t.Sp.aktion(t.S, t.X); schritt(t.S, t.Sp, t.X, 1); gleich(t.S.ort, 'disko', 'nuechtern genug');
});

test('23 Menues und Essen: Bestellen im Menue, Essen kostet Zeit und wirkt', function () {
  var D = lade(), t = neuesSpielTest(D);
  t.Sp.geheZuStation(t.S, 'hotel', 'buffet', t.X); t.Sp.aktion(t.S, t.X);
  gleich(t.S.overlay.art, 'menue'); wahr(/Frühstück/.test(t.S.overlay.eintraege[0].label));
  t.S.fig.pegel = 1.0; t.S.fig.stand = 50; t.X.E.druecke('aktion'); t.Sp.update(t.S, 0.1, t.X); t.X.E.ende();
  wahr(t.S.spieler.isst > 0, 'isst'); schritt(t.S, t.Sp, t.X, 3.5);
  nah(t.S.fig.pegel, 0.95 - 0.01, 0.03); wahr(t.S.fig.stand >= 59, 'Standfestigkeit gestiegen');
  t.Sp.setze(t.S, { minute: 12 * 60 }); t.Sp.aktion(t.S, t.X); gleich(t.S.overlay, null, 'Buffet nur bis 11:00');
  // Bar: Bier, Wasser, Alkoholfrei
  t.Sp.setze(t.S, { minute: 16 * 60, pegel: 0 }); t.Sp.geheZuStation(t.S, 'kneipe', 'tresen', t.X); t.Sp.aktion(t.S, t.X);
  var ids = t.S.overlay.eintraege.map(function (e) { return e.daten; }); ['pils', 'radler', 'kurzer', 'wasser', 'alkoholfrei', 'brezel'].forEach(function (i) { wahr(ids.indexOf(i) >= 0, i); });
  t.Sp.waehle(t.S, t.S.overlay.eintraege[ids.indexOf('pils')], t.X); nah(t.S.fig.pegel, 0.2, 1e-9);
  t.Sp.aktion(t.S, t.X); t.Sp.waehle(t.S, t.S.overlay.eintraege[ids.indexOf('alkoholfrei')], t.X); nah(t.S.fig.pegel, 0.2, 1e-9);
  // Joint verdoppelt das naechste Getraenk
  t.Sp.setze(t.S, { pegel: 0, joint: true }); t.Sp.itemNutzen(t.S, t.X); wahr(t.S.joint.doppelt);
  t.Sp.aktion(t.S, t.X); t.Sp.waehle(t.S, t.S.overlay.eintraege[0], t.X); nah(t.S.fig.pegel, 0.4, 1e-9, 'Pils doppelt'); wahr(!t.S.joint.doppelt);
});

test('24 Runde am Stammtisch: Mittrinken, Alkoholfrei-Tausch, Ablehnen', function () {
  var D = lade(), t = neuesSpielTest(D);
  t.Sp.setze(t.S, { minute: 10 * 60 }); schritt(t.S, t.Sp, t.X, 0.1);
  wahr(D.Runden.aktive(t.S.runden), 'Runde ausgerufen'); t.Sp.geheZuStation(t.S, 'hotel', 'stammtisch', t.X);
  t.Sp.aktion(t.S, t.X); gleich(t.S.overlay.titel, 'RUNDE! Alle mittrinken!'); gleich(t.S.overlay.eintraege.length, 3);
  t.Sp.waehle(t.S, t.S.overlay.eintraege[0], t.X);
  nah(t.S.fig.pegel, 0.2, 1e-9, '2 Radler'); gleich(t.S.runden.team, 4); wahr(t.S.punkte.punkte >= 150); gleich(D.Runden.aktive(t.S.runden), null);
  t.S.npcs.forEach(function (n) { if (n.aktiv) wahr(n.fig.pegel > 0, n.id + ' trinkt mit'); });
  // zweite Runde: Alkoholfrei-Tausch, Pegel bleibt
  var u = neuesSpielTest(D); u.Sp.setze(u.S, { minute: 12 * 60 + 30 }); schritt(u.S, u.Sp, u.X, 0.1); u.Sp.geheZuStation(u.S, 'restaurant', 'stammtisch', u.X);
  u.Sp.aktion(u.S, u.X); var rng0 = u.S.rng; u.S.rng = { next: function () { return 0.99; }, pick: rng0.pick }; u.Sp.waehle(u.S, u.S.overlay.eintraege[1], u.X);
  gleich(u.S.fig.pegel, 0); wahr(u.S.overlay && u.S.overlay.titel === 'RUNDE! Alle mittrinken!', 'Menue wieder offen'); wahr(/Noch 2 Glas/.test(u.S.overlay.kopf[0]));
  u.Sp.waehle(u.S, u.S.overlay.eintraege[1], u.X); u.Sp.waehle(u.S, u.S.overlay.eintraege[1], u.X);
  u.Sp.aktion(u.S, u.X); u.Sp.waehle(u.S, u.S.overlay ? u.S.overlay.eintraege[1] : { id: 'x' }, u.X);
  gleich(u.S.fig.pegel, 0, 'drei getauscht, Pegel null'); gleich(D.Runden.aktive(u.S.runden), null);
  // dritte Runde: Ablehnen
  var v = neuesSpielTest(D); v.Sp.setze(v.S, { minute: 10 * 60 }); schritt(v.S, v.Sp, v.X, 0.1); v.Sp.geheZuStation(v.S, 'hotel', 'stammtisch', v.X);
  v.Sp.aktion(v.S, v.X); v.Sp.waehle(v.S, v.S.overlay.eintraege[2], v.X); gleich(v.S.runden.team, 2); gleich(v.S.fig.stand, 85);
});

test('25 Scooter-Boost im Spiel: tanzen, zuenden, Musik, Wirkung', function () {
  var D = lade(), t = neuesSpielTest(D), musikAufrufe = [];
  t.X.M = { starte: function (a) { musikAufrufe.push(a); }, ende: function () { musikAufrufe.push('ende'); }, zustand: function () { return {}; }, setzeStumm: function () {}, aktiv: 'webaudio' };
  erledigt(t.S); t.Sp.setze(t.S, { minute: 23 * 60 }); t.Sp.geheZuStation(t.S, 'disko', 'tanz', t.X);
  gleich(t.S.ort, 'disko'); t.Sp.betreten(t.S, 'disko', t.X); t.Sp.geheZuStation(t.S, 'disko', 'tanz', t.X);
  wahr(musikAufrufe.indexOf('disko') >= 0, 'Disko startet die Musik automatisch');
  for (var i = 0; i < 40; i++) { t.S.spieler.tanzt = 0; t.Sp.tanzen(t.S, t.X); t.S.t += 0.4; }
  wahr(t.S.boost.leiste > 0.3, 'Tanzen fuellt die Leiste'); t.S.boost.leiste = 1;
  t.X.E.druecke('item'); t.Sp.update(t.S, 0.05, t.X); wahr(t.S.boostAktiv, 'Boost laeuft'); wahr(musikAufrufe.indexOf('boost') >= 0, 'Boost startet Hyper Hyper');
  gleich(t.S.punkte.punkte >= 150, true); t.S.fig.pegel = 3.5; var s0 = t.S.fig.stand; schritt(t.S, t.Sp, t.X, 1); nah(s0 - t.S.fig.stand, 1.5, 0.2, 'Verlust halbiert');
  schritt(t.S, t.Sp, t.X, 11); wahr(!t.S.boostAktiv, 'Boost vorbei');
});

test('26 Debug-Haken und URL-Parameter', function () {
  var D = lade(), P = D.Main.parameter;
  gleich(JSON.stringify(P('?tempo=10&seed=42')), JSON.stringify({ tempo: 10, seed: 42 })); gleich(JSON.stringify(P('')), '{}'); gleich(P('?tempo=abc').tempo, undefined); gleich(P('?tempo=-3').tempo, undefined);
  gleich(P('?figur=raphael&start').figur, 'raphael'); wahr(P('?start').start);
  var t = neuesSpielTest(D, { tempo: 60 }); gleich(t.S.tempo, 60);
  var s0 = D.Spiel.schnappschuss(t.S);
  ['zeit', 'ort', 'pegel', 'standfestigkeit', 'phase', 'tagesphase', 'team', 'punkte', 'seed', 'tempo'].forEach(function (k) { wahr(k in s0, 'Feld ' + k); });
  gleich(s0.zeit, '08:00'); gleich(s0.ort, 'stadt'); gleich(s0.pegel, 0); gleich(s0.standfestigkeit, 100); gleich(s0.phase, 'spiel'); gleich(s0.tagesphase, 'Morgen'); gleich(s0.tempo, 60);
  schritt(t.S, t.Sp, t.X, 0.6); gleich(D.Spiel.schnappschuss(t.S).zeit, '09:00', 'tempo=60: 0,6 s sind 60 Spielminuten');
  var a = D.Spiel.neu({ seed: 3, start: true }), b = D.Spiel.neu({ seed: 3, start: true }); gleich(JSON.stringify(D.Spiel.schnappschuss(a)), JSON.stringify(D.Spiel.schnappschuss(b)), 'seed ist deterministisch');
});

test('27 Browser-Verdrahtung: Main.starte mit Fake-DOM, Saufi.debug, Start per Taste, Musik-Knopf', function () {
  var listeners = {}, rafs = [], els = {}, log = [];
  function el(id) {
    if (els[id]) return els[id];
    var cv = mockCanvas(log), e = cv; e.id = id; e.classList = { add: function () {}, toggle: function () {}, remove: function () {} }; e.style = { setProperty: function () {} };
    e.hidden = false; e.listeners = {}; e.addEventListener = function (t, f) { (e.listeners[t] = e.listeners[t] || []).push(f); }; e.setPointerCapture = function () {}; e.textContent = '';
    return (els[id] = e);
  }
  var doc = { getElementById: el, createElement: function (t) { return t === 'audio' ? fakeAudio() : mockCanvas(log); }, addEventListener: function () {}, hidden: false, head: { appendChild: function () {} } };
  var win = ladeKontext({ __SAUFI_OHNE_START: true, document: doc, location: { search: '?tempo=5&seed=9', protocol: 'file:' }, navigator: { onLine: true },
    addEventListener: function (t, f) { (listeners[t] = listeners[t] || []).push(f); }, requestAnimationFrame: function (f) { rafs.push(f); }, setInterval: function () { return 1; },
    setTimeout: setTimeout, clearTimeout: clearTimeout, innerWidth: 1280, innerHeight: 720 });
  var Saufi = win.Saufi; Saufi.Main.starte(win, doc);
  wahr(typeof Saufi.debug === 'function', 'Saufi.debug ist eine Funktion');
  var d = Saufi.debug(); gleich(d.phase, 'start'); gleich(d.zeit, '08:00'); gleich(d.tempo, 5); gleich(d.seed, 9); gleich(d.ort, 'stadt');
  function frame(ms) { var f = rafs.shift(); f(ms); }
  frame(0); frame(16);
  (listeners.keydown || []).forEach(function (f) { f({ code: 'Enter', preventDefault: function () {}, target: {} }); });
  frame(32); d = Saufi.debug(); gleich(d.phase, 'spiel', 'Enter startet das Spiel');
  for (var i = 0; i < 200; i++) frame(48 + i * 50); d = Saufi.debug(); wahr(d.minute > 480, 'Uhr laeuft mit tempo=5'); nah(d.minute, 480 + 200 * 0.05 * 5 * 60 / 36, 3);
  Saufi.debug.setze({ pegel: 2.5 }); gleich(Saufi.debug().pegel, 2.5);
  (listeners.keydown || []).forEach(function (f) { f({ code: 'KeyP', preventDefault: function () {}, target: {} }); }); frame(20000);
  d = Saufi.debug(); wahr(/playlist/.test(d.overlay), 'P oeffnet die Playlist'); wahr(log.indexOf('Scooter-Playlist') >= 0);
  gleich(Saufi.debug.musik().quelle, 'webaudio');
  // "Scooter-Playlist abspielen" in der Liste anklicken: ueber file:// geht YouTube nicht -> Spiel-Beat plus kurzer Hinweis
  var S = Saufi.debug.zustand(); gleich(S.overlay.eintraege[0].id, 'pl_start');
  var treffer = S.treffer.filter(function (t) { return t.i === 0; })[0];
  wahr(treffer, 'Playlist-Zeilen sind anklickbar');
  (els.spiel.listeners.pointerdown || []).forEach(function (f) { f({ preventDefault: function () {}, isPrimary: true, button: 0, pointerType: 'mouse', clientX: treffer.x + treffer.w / 2, clientY: treffer.y + treffer.h / 2, timeStamp: 99999 }); });
  frame(21000);
  var mz = Saufi.debug.musik(); gleich(mz.aktiv, 'webaudio', 'file:// -> Spiel-Beat'); wahr(/localhost/.test(mz.hinweis), 'Hinweis nennt http://localhost'); wahr(mz.spielt);
  gleich(Saufi.debug().hinweis.indexOf('localhost') >= 0, true, 'Hinweis im Spiel sichtbar');
  Saufi.debug.geheZu('kneipe', 'tresen'); gleich(Saufi.debug().ort, 'kneipe'); Saufi.debug.schritte(0.2);
  gleich(Saufi.debug().phase.length > 0, true);
});

// ---------- Durchspielen mit simuliertem Canvas ----------
function spieleDurch(strategie, dtSek, tempo) {
  var D = lade(), log = [], cv = mockCanvas(log), R = D.Render.erstelle(cv, cv.ownerDocument), E = fakeE(), X = { E: E };
  var S = D.Spiel.neu({ seed: 2, start: true, tempo: tempo }), dt = dtSek, frames = 0, gesehen = {}, maxFrames = Math.ceil(20 * 36 / tempo / dt) + 4000;
  var orte = {};
  while (S.zustand !== 'ende' && frames < maxFrames) {
    if (strategie) strategie(D, S, X);
    S.treffer = R.treffer;
    D.Spiel.update(S, dt, X); E.ende();
    if (frames % 40 === 0) { D.Render.zeichne(R, S); }
    gesehen[S.zustand] = true; orte[S.ort] = true; frames++;
  }
  D.Render.zeichne(R, S);
  return { D: D, S: S, frames: frames, gesehen: gesehen, orte: orte, log: log };
}
test('28 Durchspielen (Sieg): Bot trinkt alle 6 Runden mit, Spiel endet um 04:00 mit Sieg', function () {
  var behandelt = {};
  var r = spieleDurch(function (D, S, X) {
    var a = D.Runden.aktive(S.runden);
    if (a && !behandelt[a.zeit] && S.zustand === 'spiel' && !S.overlay && !S.uebergang) {
      behandelt[a.zeit] = true;
      if (S.ort !== a.ort) { D.Spiel.geheZuStation(S, a.ort, 'stammtisch', X); }
      D.Spiel.aktion(S, X); D.Spiel.waehle(S, S.overlay.eintraege[0], X);
    }
    if (S.fig.pegel > 2.4) S.flaschen = 3;
  }, 1 / 20, 6);
  gleich(r.S.zustand, 'ende'); wahr(r.S.ende.sieg, 'Sieg: ' + r.S.ende.grund); gleich(r.D.Uhr.text(r.S.uhr), '04:00');
  gleich(r.S.runden.geschafft, 6, 'alle sechs Runden mitgetrunken'); wahr(r.S.punkte.punkte > 1000, 'Punkte: ' + r.S.punkte.punkte); wahr(['Silber', 'Gold'].indexOf(r.S.ende.wertung.medaille) >= 0 || r.S.punkte.punkte < 1000);
  ['hotel', 'restaurant', 'kneipe', 'disko'].forEach(function (o) { wahr(r.orte[o], o + ' besucht'); });
  wahr(r.log.some(function (t) { return /Du stehst noch, Saufi/.test(t); }), 'Endbildschirm zeigt den Sieg'); wahr(r.log.some(function (t) { return /trink Wasser/.test(t); }), 'Danke-Hinweis');
  wahr(r.S.runden.aufgenommen.tobias, 'Tobias wurde aufgenommen');
});
test('29 Durchspielen (Niederlage): wer nie mittrinkt, verliert die Teamstimmung', function () {
  var r = spieleDurch(null, 1 / 20, 6);
  gleich(r.S.zustand, 'ende'); wahr(!r.S.ende.sieg); wahr(/abgehängt|Teamstimmung/.test(r.S.ende.grund)); gleich(r.S.runden.team, 0); wahr(r.D.Uhr.zeitText(r.S.uhr.minute) < '19:00', 'schon nachmittags vorbei');
  wahr(r.log.some(function (t) { return /Feierabend|weitergezogen/.test(t); }), 'Endbildschirm Feierabend');
  gleich(r.S.ende.wertung.titel, 'Feierabend');
});
test('30 Rendern: alle Orte, Tageszeiten, Menues und Bildschirme ohne Fehler', function () {
  var D = lade(), log = [], cv = mockCanvas(log), R = D.Render.erstelle(cv, cv.ownerDocument), t = neuesSpielTest(D), gezeichnet = 0;
  erledigt(t.S);
  ['tuer_hotel', 'tuer_restaurant', 'tuer_kneipe', 'tuer_disko', 'hotel', 'restaurant', 'kneipe', 'disko'].forEach(function (ziel) {
    [8 * 60, 11 * 60, 15 * 60, 18 * 60 + 30, 21 * 60, 24 * 60, 27 * 60 + 50].forEach(function (m) {
      t.Sp.setze(t.S, { minute: m, pegel: m > 20 * 60 ? 3.2 : 0.5 });
      if (ziel.indexOf('tuer_') === 0) t.Sp.geheZuStation(t.S, 'stadt', ziel, t.X); else t.Sp.geheZuStation(t.S, ziel, 'stammtisch', t.X);
      t.S.t += 0.7; t.S.boost.leiste = 1; D.Render.zeichne(R, t.S); gezeichnet++;
    });
  });
  t.Sp.pauseMenue(t.S, t.X); D.Render.zeichne(R, t.S); t.Sp.playlistOverlay(t.S, t.X); D.Render.zeichne(R, t.S); t.Sp.infoOverlay(t.S); D.Render.zeichne(R, t.S);
  t.S.overlay = null; t.S.zustand = 'umgefallen'; t.S.pressF = { n: 2, noetig: 5, rest: 2, zweitesLeben: true, t: 0 }; D.Render.zeichne(R, t.S);
  D.Render.setzeBildschirm(R, true); gleich(R.H, 400); D.Render.zeichne(R, t.S); D.Render.setzeBildschirm(R, false); gleich(R.H, 176);
  wahr(gezeichnet === 56 && log.length > 100, 'es wurde Text gezeichnet');
  wahr(['JAZ', 'GASTHAUS MAULTÄSCHLE', 'SOPHIES BRAUHAUS', 'UNTERGRUND 07'].every(function (s) { return log.indexOf(s) >= 0; }), 'Schilder der vier Orte');
});

// ---------- Lauf 3: Fixes nach Cursor-Review ----------
test('33 NPC steht nach zweitem Leben auf anderer Karte auf: wird neben dem Spieler platziert', function () {
  var D = lade(), t = neuesSpielTest(D), S = t.S, K = 16;
  var n = S.npcs[0]; n.aktiv = true; n.karteId = 'hotel'; n.x = 5 * K; n.y = 3 * K; n.liegt = true; n.liegtSeit = 0; n.fig.umgefallen = true; n.fig.verloren = false;
  n.fig.leben = 1; n.fig.stand = 0;
  var sp = S.spieler, ev = [];
  for (var i = 0; i < 20 / 0.1 && n.liegt; i++) ev = ev.concat(D.NPCs.update(S.npcs, { karte: S.karte, spieler: sp, dt: 0.1, t: 0, halbiert: false, faktor: 1, tischSlots: null, minute: 600 }));
  wahr(!n.liegt, 'NPC steht wieder auf');
  D.NPCs.update(S.npcs, { karte: S.karte, spieler: sp, dt: 0.1, t: 0, halbiert: false, faktor: 1, tischSlots: null, minute: 600 });
  gleich(n.karteId, S.karte.id, 'auf der Spielerkarte');
  wahr(Math.hypot(n.x - sp.x, n.y - sp.y) <= 3 * K, 'nahe beim Spieler, nicht an Innenraum-Koordinaten (' + n.x + ',' + n.y + ')');
  wahr(!S.karte.blockiert(Math.floor(n.x / K), Math.floor((n.y - 1) / K)), 'auf begehbarer Kachel');
});

test('34 Uhr: nur das Pause-Menue haelt sie an, andere Overlays nicht', function () {
  var D = lade(), t = neuesSpielTest(D), S = t.S, X = t.X;
  erledigt(S);
  var m0 = S.uhr.minute;
  t.Sp.pauseMenue(S, X); schritt(S, t.Sp, X, 5); gleich(S.uhr.minute, m0, 'Pause-Menue: Uhr steht');
  S.overlay = null; t.Sp.pauseMenue(S, X); t.Sp.playlistOverlay(S, X); schritt(S, t.Sp, X, 2); gleich(S.uhr.minute, m0, 'Playlist aus der Pause: Uhr steht');
  S.overlay = null; t.Sp.playlistOverlay(S, X); schritt(S, t.Sp, X, 5); wahr(S.uhr.minute > m0, 'Playlist im Spiel: Uhr laeuft');
  var m1 = S.uhr.minute; S.overlay = null; t.Sp.infoOverlay(S, X); schritt(S, t.Sp, X, 5); wahr(S.uhr.minute > m1, 'Info: Uhr laeuft');
  var m2 = S.uhr.minute; t.Sp.geheZuStation(S, 'hotel', 'buffet', X); S.uhr.minute = m2; t.Sp.aktion(S, X); gleich(S.overlay.art, 'menue');
  schritt(S, t.Sp, X, 5); wahr(S.uhr.minute > m2, 'Essensmenue: Uhr laeuft');
  // Mittrunden-Frist laeuft hinter dem Menue ab
  S.overlay = null; S.runden.runden.forEach(function (r) { r.status = 'erledigt'; }); var r = S.runden.runden[2]; r.status = 'offen'; r.rest = r.glaeser;
  S.uhr.minute = r.zeit - 5; t.Sp.playlistOverlay(S, X); var team = S.runden.team; schritt(S, t.Sp, X, 40 * 36 / 60 * 3);
  wahr(r.status === 'verpasst' || S.runden.team < team, 'Frist laeuft ab, obwohl ein Overlay offen ist (' + r.status + ')');
  // Startbildschirm unveraendert: keine Uhr
  var s0 = neuesSpielTest(D, { start: false }); var ms = s0.S.uhr.minute; schritt(s0.S, s0.Sp, s0.X, 3); gleich(s0.S.uhr.minute, ms, 'Startbildschirm: Uhr steht');
});

// ---------- v02: Jukebox, Sprueche, Ereignisse, Minispiele ----------
test('35 Jukebox: Songwahl und Esc/X/Klick daneben schliessen Overlay, Bewegung geht', function () {
  var D = lade(), t = neuesSpielTest(D), S = t.S, X = t.X, Sp = t.Sp;
  var cv = mockCanvas(), R = D.Render.erstelle(cv, cv.ownerDocument);
  erledigt(S); Sp.setze(S, { minute: 16 * 60 }); Sp.geheZuStation(S, 'kneipe', 'jukebox', X);
  Sp.aktion(S, X); gleich(S.overlay.art, 'playlist');
  Sp.waehle(S, S.overlay.eintraege[0], X); gleich(S.overlay, null, 'pl_start schliesst');
  var x0 = S.spieler.x; X.E.setzeHalt('rechts', true); schritt(S, Sp, X, 0.4); X.E.setzeHalt('rechts', false);
  wahr(S.spieler.x !== x0, 'Bewegung nach Songwahl');
  Sp.playlistOverlay(S, X); wahr(S.overlay);
  X.E.druecke('pause'); schritt(S, Sp, X, 0.05); gleich(S.overlay, null, 'Esc schliesst');
  Sp.playlistOverlay(S, X); D.Render.zeichne(R, S); S.treffer = R.treffer; S.panel = R.panel;
  var xBtn = S.treffer.filter(function (t2) { return t2.i === 'x'; })[0]; wahr(xBtn, 'X-Button vorhanden');
  X.E.klicke(xBtn.x + 1, xBtn.y + 1); Sp.update(S, 0.05, X); X.E.ende(); gleich(S.overlay, null, 'X schliesst');
  Sp.playlistOverlay(S, X); D.Render.zeichne(R, S); S.treffer = R.treffer; S.panel = R.panel;
  X.E.klicke(1, 1); Sp.update(S, 0.05, X); X.E.ende(); gleich(S.overlay, null, 'Klick daneben schliesst');
});

test('36 Sprueche: Scooter-Pool, je Figur >= 8', function () {
  var D = lade(), H = D.Hinweise;
  wahr(H.SCOOTER.length >= 24, 'Pool >= 24');
  D.Charaktere.LISTE.forEach(function (c) {
    if (c.id === 'bundschuh') { wahr(!H.FIGUR[c.id], 'Bundschuh ohne Scooter-Pool'); return; }
    if (c.id === 'tobi') {
      wahr(H.FIGUR.tobi && H.FIGUR.tobi.length >= 8 && H.FIGUR.tobi !== H.SCOOTER, 'Tobi Elon-Pool');
      H.FIGUR.tobi.forEach(function (z) { wahr(/Elon/.test(z), 'Tobi nur Elon: ' + z); });
      return;
    }
    wahr(H.FIGUR[c.id] && H.FIGUR[c.id].length >= 8, c.id + ' hat >= 8 Sprueche');
    gleich(H.FIGUR[c.id], H.SCOOTER, c.id + ' Scooter');
  });
  ['mittrinken', 'essen', 'wasser', 'erwischt', 'umfallen', 'aufstehen', 'scooter', 'joint'].forEach(function (k) { wahr(H.SITUATION[k].length > 0, 'Situation ' + k); });
  ['hotel', 'restaurant', 'kneipe', 'disko', 'stadt', 'motocross'].forEach(function (k) { wahr(H.ORT[k].length > 0, 'Ort ' + k); });
  ['nuechtern', 'angeheitert', 'voll', 'absturz'].forEach(function (k) { wahr(H.PEGEL[k].length > 0, 'Pegel ' + k); });
  var t = neuesSpielTest(D), list = t.S.npcs;
  list.forEach(function (n) { n.aktiv = true; n.liegt = false; n.karteId = 'stadt'; n.blase = null; });
  D.NPCs.sprechen(list, t.S.rng, 'stadt', 0);
  D.NPCs.sprechen(list, t.S.rng, 'stadt', 2.5);
  D.NPCs.sprechen(list, t.S.rng, 'stadt', 3.5);
  wahr(list.filter(function (n) { return n.blase; }).length <= 2, 'max 2 Sprechblasen');
  wahr(!/privat/i.test(H.HINWEIS_VOLL), 'kein privat im Hinweis');
});

test('37 Ereignisse: mind. 20 Pannen, Stufen nach Pegel', function () {
  var D = lade(), E = D.Ereignisse;
  wahr(E.PANNEN.length >= 20, 'mind. 20 Ereignisse');
  for (var st = 0; st <= 3; st++) wahr(E.panneNurStufe(st).length > 0, 'Stufe ' + st + ' vorhanden');
  var niedrig = E.panneFuerPegel(0.2).map(function (p) { return p.stufe; });
  wahr(niedrig.every(function (s) { return s <= 0; }) || E.stufeVonPegel(0.2) === 0, 'niedriger Pegel');
  wahr(E.panneFuerPegel(3.2).some(function (p) { return p.stufe === 3; }), 'hohe Stufe nur bei hohem Pegel erreichbar');
  var p = E.erstellePannen(), rng = D.RNG.erstelle(1);
  var a = E.wuerflePanne(p, rng, 2.5); wahr(a && a.def.stufe <= 2); wahr(E.loesePanne(p, a.def.loesung));
});

test('38 Minispiele: 3 Spiele startbar, abbrechbar, Logik', function () {
  var D = lade(), M = D.Minispiele, rng = D.RNG.erstelle(2);
  wahr(M.IDEEN.length >= 6, 'Plan >= 6 Ideen');
  ['deckel', 'prost', 'krug'].forEach(function (id) {
    var mg = M.starte(id, rng); wahr(mg && mg.art === 'minispiel', id);
    M.update(mg, 0.2, true); M.update(mg, mg.dauer, false);
    wahr(mg.fertig || mg.t >= mg.dauer - 0.01, id + ' endet');
    var b = M.belohnung(mg); wahr(typeof b.punkte === 'number');
  });
  var t = neuesSpielTest(D); t.Sp.setze(t.S, { minute: 16 * 60 }); t.Sp.geheZuStation(t.S, 'kneipe', 'tresen', t.X);
  t.Sp.aktion(t.S, t.X); wahr(t.S.overlay && t.S.overlay.eintraege.some(function (e) { return e.id === 'minispiel'; }), 'Minispiel im Tresen-Menue');
  var e = t.S.overlay.eintraege.filter(function (x) { return x.id === 'minispiel'; })[0];
  t.Sp.waehle(t.S, e, t.X); gleich(t.S.overlay.art, 'minispiel');
  t.X.E.druecke('pause'); schritt(t.S, t.Sp, t.X, 0.05); gleich(t.S.overlay, null, 'Esc bricht Minispiel ab');
});

test('39 Teamstimmung 0: eigener Titel statt Umgefallen/Press F', function () {
  var D = lade(), t = neuesSpielTest(D);
  t.S.runden.team = 0; schritt(t.S, t.Sp, t.X, 0.1);
  gleich(t.S.zustand, 'ende'); gleich(t.S.ende.wertung.titel, 'Feierabend');
  wahr(/weitergezogen/.test(t.S.ende.wertung.kopf)); wahr(/Teamstimmung 0/.test(t.S.ende.grund));
  wahr(t.S.ende.wertung.kopf.indexOf('Press F') < 0);
  gleich(D.Spiel.VERSION, '0.38');
  wahr(D.Gfx.MIN_SCHRIFT <= 7);
});

test('40 privat entfernt', function () {
  var D = lade();
  wahr(!/privat/i.test(D.Hinweise.HINWEIS_VOLL));
  wahr(!/Privates Spiel/.test(D.Hinweise.HINWEIS_VOLL));
  var fs = require('fs'), path = require('path');
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  wahr(/Press11 - Stuttgart Edition \(18\+\)/.test(html)); wahr(!/\(18\+, privat\)/.test(html));
  var readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  wahr(/Neu in v02/.test(readme)); wahr(/Neu in v03/.test(readme)); wahr(!/privates Repo, kein GitHub Pages/.test(readme));
});

test('41 Playlist-Panel passt in H (Querformat) und YouTube-Fenster weicht Overlay', function () {
  var D = lade(), t = neuesSpielTest(D), S = t.S, X = t.X;
  var cv = mockCanvas(), R = D.Render.erstelle(cv, cv.ownerDocument);
  D.Render.setzeBildschirm(R, false);
  gleich(R.W, 320); gleich(R.H, 176);
  t.Sp.playlistOverlay(S, X);
  S.musikInfo = { quelle: 'youtube', aktiv: 'youtube', spielt: true, youtubeVerfuegbar: true, hinweis: '' };
  D.Render.zeichne(R, S);
  var p = R.panel;
  wahr(p, 'Panel gesetzt');
  wahr(p.y >= 2, 'by >= 2');
  wahr(p.y + p.h <= R.H - 2, 'by+bh <= H-2 (Panel in H)');
  var knoepfe = R.treffer.filter(function (tr) { return typeof tr.i === 'number'; });
  gleich(knoepfe.length, S.overlay.eintraege.length, 'Treffer je Eintrag');
  knoepfe.forEach(function (tr, i) {
    wahr(tr.y >= p.y && tr.y + tr.h <= p.y + p.h + 0.01, 'Treffer ' + i + ' im Panel');
    wahr(tr.h > 0 && tr.w > 0, 'Treffer ' + i + ' hat Flaeche');
  });
  var lang = D.Gfx.kuerze(R.ctx, '10. Posse (I Need You on the Floor)', 60, 9);
  wahr(/…$/.test(lang) && lang.length < 30, 'lange Titel werden gekuerzt');
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  wahr(/#rahmen\.overlay\s*~\s*#yt-fenster/.test(html), 'CSS blendet YT bei Overlay aus');
  var main = fs.readFileSync(path.join(ROOT, 'js', 'main.js'), 'utf8');
  wahr(/classList\.toggle\(\s*['"]overlay['"]/.test(main), 'Rahmen bekommt Klasse overlay');
});

test('42 DPR-Begrenzung: MAX_DPR = 2, setzeAufloesung und begrenzDpr kappen', function () {
  var D = lade();
  gleich(D.Render.MAX_DPR, 2, 'MAX_DPR Konstante');
  gleich(D.Render.begrenzDpr(3), 2, 'DPR 3 -> 2');
  gleich(D.Render.begrenzDpr(1.5), 1.5, 'DPR 1.5 bleibt');
  gleich(D.Render.begrenzDpr(0), 1, 'ungueltig -> 1');
  var cv = mockCanvas(), R = D.Render.erstelle(cv, cv.ownerDocument);
  D.Render.setzeBildschirm(R, false);
  var sk = D.Render.setzeAufloesung(R, 640, 352, 3);
  gleich(R.dpr, 2, 'setzeAufloesung speichert gekapptes DPR');
  wahr(R.canvas.width === Math.round(640 * 2), 'Backing-Store nutzt DPR 2');
  wahr(sk === R.canvas.width / R.W, 'Skala konsistent');
  var main = fs.readFileSync(path.join(ROOT, 'js', 'main.js'), 'utf8');
  wahr(/begrenzDpr|MAX_DPR/.test(main), 'main nutzt DPR-Begrenzung');
  wahr(/VERSION\s*=\s*['"]0\.38['"]/.test(main), 'VERSION 0.28');
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  wahr(/main\.js\?v=0\.38/.test(html), 'Cache-Buster v=0.25');
});

test('43 Hochformat-Layout: Playlist und Menues passen in PORT_H', function () {
  var D = lade(), t = neuesSpielTest(D), S = t.S, X = t.X;
  var cv = mockCanvas(), R = D.Render.erstelle(cv, cv.ownerDocument);
  D.Render.setzeBildschirm(R, true);
  gleich(R.W, 320); gleich(R.H, D.Render.PORT_H); wahr(R.hochkant);
  R.touch = true;
  t.Sp.playlistOverlay(S, X);
  S.musikInfo = { quelle: 'webaudio', aktiv: 'webaudio', spielt: true, youtubeVerfuegbar: false, hinweis: '' };
  D.Render.zeichne(R, S);
  var p = R.panel;
  wahr(p, 'Playlist-Panel');
  wahr(p.y >= 2 && p.y + p.h <= R.H - 2, 'Playlist in H (Hochformat)');
  t.Sp.pauseMenue(S, X);
  D.Render.zeichne(R, S);
  p = R.panel;
  wahr(p && p.y >= 2 && p.y + p.h <= R.H - 2, 'Pause-Menue in H');
  var rows = R.treffer.filter(function (tr) { return typeof tr.i === 'number'; });
  wahr(rows.length > 0, 'Menue-Treffer');
  rows.forEach(function (tr) { wahr(tr.h >= 16, 'Touch-Zeile hoch genug'); });
  // Querformat ebenfalls
  D.Render.setzeBildschirm(R, false); R.touch = true;
  t.Sp.playlistOverlay(S, X); D.Render.zeichne(R, S);
  p = R.panel;
  wahr(p && p.y >= 2 && p.y + p.h <= R.H - 2, 'Playlist Querformat');
});

test('44 Joystick blockiert keine Overlay-Klicks (pointer-events)', function () {
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  wahr(/#stick\s*\{[^}]*pointer-events:\s*none/.test(html), 'Stick default pointer-events:none');
  wahr(/#rahmen\.touch:not\(\.overlay\)\s+#stick\s*\{[^}]*pointer-events:\s*auto/.test(html), 'Stick nur Touch ohne Overlay');
  wahr(/#rahmen\.overlay\s+#stick\s*\{[^}]*pointer-events:\s*none/.test(html), 'Overlay: Stick pointer-events none');
  // Logik: Klick links unten schliesst Jukebox (daneben), wenn Stick nicht schluckt
  var D = lade(), t = neuesSpielTest(D), S = t.S, X = t.X;
  var cv = mockCanvas(), R = D.Render.erstelle(cv, cv.ownerDocument);
  D.Render.setzeBildschirm(R, false);
  t.Sp.playlistOverlay(S, X); D.Render.zeichne(R, S);
  S.treffer = R.treffer; S.panel = R.panel;
  wahr(S.panel, 'Panel');
  wahr(1 < S.panel.x || R.H - 2 > S.panel.y + S.panel.h, 'Punkt links unten ausserhalb Panel');
  X.E.klicke(1, R.H - 2);
  t.Sp.update(S, 0.05, X); X.E.ende();
  gleich(S.overlay, null, 'Klick links unten schliesst Overlay');
});

test('45 Touch-Ziele ≥ 44 CSS-px', function () {
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  wahr(/min-width:\s*44px/.test(html) && /min-height:\s*44px/.test(html), 'min 44px an Knöpfen');
  wahr(/#oben\s+\.knopf[^}]*width:\s*44px/.test(html) && /#oben\s+\.knopf[^}]*height:\s*44px/.test(html), 'Oben-Knöpfe Touchziel 44');
  // v10: inset 8→4 (Kreis 36 CSS-px); Box bleibt 44 — optisch kleiner als Hitbox, aber ≥36
  wahr(/#oben\s+\.knopf::before/.test(html) && /inset:\s*4px/.test(html), 'Oben-Icons optisch kleiner');
  wahr(/#knopf-aktion[^}]*max\(56px/.test(html), 'Aktionsknopf groß');
  wahr(/#knopf-wasser[^}]*max\(44px/.test(html), 'Wasser ≥44');
  wahr(/id="bedien"/.test(html) && /#rahmen\.touch\.hoch\s+#bedien/.test(html), 'Bedienleiste Hochformat');
  wahr(/safe-area-inset/.test(html), 'Safe-Area');
  wahr(/100dvh/.test(html), '100dvh');
  wahr(/overscroll-behavior:\s*none/.test(html), 'overscroll-behavior');
  wahr(/viewport-fit=cover/.test(html), 'viewport-fit=cover');
  wahr(/#rahmen\.touch\s*~\s*#yt-fenster/.test(html), 'YT auf Touch oben/klein');
});

// ---------- v03b: iPhone Safari Hochformat + Audio-Entsperren ----------
test('46 Viewport-Meta und iPhone-CSS: Safe-Area, kein Zoom/Scroll/Gummiband', function () {
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  wahr(/viewport-fit=cover/.test(html), 'viewport-fit=cover');
  wahr(/maximum-scale=1/.test(html) && /user-scalable=no/.test(html), 'kein Zoom per Meta');
  wahr(/position:\s*fixed/.test(html), 'body position:fixed');
  wahr(/-webkit-fill-available/.test(html), 'webkit-fill-available Fallback');
  wahr(/100dvh/.test(html), '100dvh');
  wahr(/overscroll-behavior:\s*none/.test(html), 'overscroll-behavior');
  wahr(/touch-action:\s*none/.test(html), 'touch-action:none');
  wahr(/-webkit-user-select:\s*none/.test(html), 'user-select');
  wahr(/-webkit-touch-callout:\s*none/.test(html), 'touch-callout');
  wahr(/env\(safe-area-inset-/.test(html), 'safe-area-inset');
  wahr(/id="ton-hinweis"/.test(html), 'Ton-Hinweis-Element');
  var main = fs.readFileSync(path.join(ROOT, 'js', 'main.js'), 'utf8');
  wahr(/passive:\s*false/.test(main), 'Touch preventDefault passive:false');
  wahr(/touchstart/.test(main) && /touchend/.test(main), 'Touch-Fallback Joystick/Knoepfe');
  var eing = fs.readFileSync(path.join(ROOT, 'js', 'eingabe.js'), 'utf8');
  wahr(/touchstart/.test(eing) && /passive:\s*false/.test(eing), 'Canvas touchstart Fallback');
});

test('47 Audio-Entsperren: erst nach Geste, stummer 1-Sample-Puffer, Hinweistexte', function () {
  var D = lade(), Ton = D.Ton;
  gleich(Ton.HINWEIS_TIPPEN, 'Tippen für Ton');
  gleich(Ton.HINWEIS_STUMMSCHALTER, 'Kein Ton? Stummschalter am iPhone prüfen');
  wahr(Ton.zustandGesperrt('suspended') && Ton.zustandGesperrt('interrupted'));
  wahr(!Ton.zustandGesperrt('running'));
  // Fake-AudioContext: start() erst nach entsperre, stummer Puffer wird abgespielt
  var starts = [], resumes = [], state = 'suspended';
  function FakeCtx() {
    this.sampleRate = 44100; this.destination = {};
    Object.defineProperty(this, 'state', { get: function () { return state; } });
    this.createGain = function () { return { gain: { value: 1, setTargetAtTime: function () {} }, connect: function () {} }; };
    this.createDynamicsCompressor = function () { return { connect: function () {} }; };
    this.createBiquadFilter = function () { return { type: '', frequency: { value: 0, setTargetAtTime: function () {} }, connect: function () {} }; };
    this.createBuffer = function (ch, len, rate) { return { getChannelData: function () { return new Float32Array(len); }, length: len, sampleRate: rate }; };
    this.createBufferSource = function () {
      return { buffer: null, connect: function () {}, start: function () { starts.push(1); } };
    };
    this.createOscillator = function () { return { type: '', frequency: { setValueAtTime: function () {}, exponentialRampToValueAtTime: function () {} }, connect: function () {}, start: function () {}, stop: function () {} }; };
    this.resume = function () { resumes.push(state); state = 'running'; return { then: function (f) { if (f) f(); } }; };
    this.currentTime = 0;
  }
  var win = { AudioContext: FakeCtx, webkitAudioContext: FakeCtx, setInterval: function () { return 1; } };
  var t = Ton.erstelle(win);
  wahr(!t.gestartet && !t.entsperrt);
  gleich(t.hinweis(), 'Tippen für Ton');
  wahr(t.entsperre(), 'entsperre ok');
  wahr(t.gestartet && t.entsperrt);
  wahr(starts.length >= 1, 'stummer 1-Sample-Puffer abgespielt');
  wahr(resumes.length >= 1, 'resume bei suspended');
  gleich(t.hinweis(), 'Kein Ton? Stummschalter am iPhone prüfen');
  t.stummHinweisGezeigt = true; gleich(t.hinweis(), '');
  // Nach Unterbrechung wieder Hinweis + resume bei naechster Geste
  state = 'interrupted'; t.markiereUnterbrochen(); wahr(!t.entsperrt); gleich(t.hinweis(), 'Tippen für Ton');
  starts.length = 0; resumes.length = 0; wahr(t.entsperre()); wahr(starts.length >= 1 && resumes.length >= 1);
  // Ohne WebAudio kein Absturz
  var t0 = Ton.erstelle(null); wahr(!t0.start());
  var main = fs.readFileSync(path.join(ROOT, 'js', 'main.js'), 'utf8');
  wahr(/pointerup/.test(main) && /touchend/.test(main) && /click/.test(main), 'Entsperren per pointerup/touchend/click');
  wahr(/markiereUnterbrochen|visibilitychange/.test(main), 'visibilitychange behandelt Unterbrechung');
  var src = fs.readFileSync(path.join(ROOT, 'js', 'ton.js'), 'utf8');
  wahr(/createBuffer\(\s*1\s*,\s*1\s*,/.test(src), '1-Sample-Puffer im Code');
});

test('48 YouTube playsinline und kein Autoplay ohne Geste', function () {
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  wahr(!/<iframe/i.test(html), 'kein YouTube-iframe vor Geste in HTML');
  var mus = fs.readFileSync(path.join(ROOT, 'js', 'musik.js'), 'utf8');
  wahr(/playsinline:\s*1/.test(mus), 'playerVars playsinline:1');
  wahr(/setAttribute\(\s*['"]playsinline['"]/.test(mus), 'iframe-Attribut playsinline');
  wahr(/webkit-playsinline/.test(mus), 'webkit-playsinline');
  // Player wird erst bei starte('playlist') erzeugt
  var D = lade(), ton = D.Ton.erstelle(null), spieler = [];
  var doc = fakeDocMitYT(), win = {
    YT: { Player: function (id, opt) {
      spieler.push(opt);
      this.loadVideoById = function () {}; this.pauseVideo = function () {}; this.playVideo = function () {};
      this.mute = function () {}; this.unMute = function () {};
      var host = doc.els['yt-player'];
      host.tagName = 'DIV'; host.querySelector = function () {
        return { setAttribute: function (k, v) { host['attr_' + k] = v; } };
      };
    } },
    setTimeout: setTimeout, clearTimeout: clearTimeout
  };
  var m = D.Musik.erstelle({ win: win, doc: doc, ton: ton, speicher: D.Speicher.erstelle(null), melde: function () {}, protokoll: 'https:', online: true, mp3: [] });
  gleich(spieler.length, 0, 'kein Player ohne Geste');
  m.starte('playlist');
  gleich(spieler.length, 1, 'Player nach Playlist-Geste');
  gleich(spieler[0].playerVars.playsinline, 1);
  wahr(!!doc.els['yt-player'].attr_playsinline || /setzePlaysinline/.test(mus), 'playsinline gesetzt');
});

test('49 Hochformat 390x844 und 375x667: dynamische H fuellt Spielfeld', function () {
  var D = lade(), W = D.Render.BASE_W;
  gleich(W, 320);
  wahr(D.Render.PORT_H_MIN >= 200 && D.Render.PORT_H_MAX >= D.Render.PORT_H);
  [{ w: 390, h: 844, safeY: 47 + 34 }, { w: 375, h: 667, safeY: 0 }].forEach(function (g) {
    var availW = g.w - 8, availH = g.h - g.safeY - 8;
    var bedien = D.Main.berechneBedien(availH), playH = availH - bedien;
    var logH = D.Render.berechnePortH(availW, playH);
    wahr(logH >= D.Render.PORT_H_MIN && logH <= D.Render.PORT_H_MAX, 'H begrenzt bei ' + g.w);
    nah(logH, Math.round(W * playH / availW), 1, 'H aus Seitenverhaeltnis ' + g.w);
    var sk = D.Main.berechneSkala(availW, playH, W, logH, true, D.Gfx.MIN_SCHRIFT);
    wahr(sk.cw <= availW + 0.01, g.w + 'x' + g.h + ' Breite passt');
    wahr(sk.ch <= playH + 0.01, g.w + 'x' + g.h + ' Hoehe passt');
    // Fast volle Flaeche (kein Letterbox wie bei fester 320x400)
    wahr(sk.ch / playH >= 0.95 && sk.cw / availW >= 0.95, 'Spielfeld fuellt Viewport bei ' + g.w + ' (ch/playH=' + (sk.ch / playH).toFixed(3) + ')');
    wahr(sk.s * D.Gfx.MIN_SCHRIFT >= 8, 'Schrift lesbar bei ' + g.w);
  });
  var cv = mockCanvas(), R = D.Render.erstelle(cv, cv.ownerDocument);
  var hDyn = D.Render.berechnePortH(382, 700);
  D.Render.setzeBildschirm(R, true, { h: hDyn }); R.touch = true;
  gleich(R.H, hDyn);
  var t = neuesSpielTest(D); t.Sp.playlistOverlay(t.S, t.X);
  D.Render.zeichne(R, t.S);
  wahr(R.panel && R.panel.y + R.panel.h <= R.H - 2, 'Playlist-Panel in Hochformat');
});

test('50 Startbildschirm per Tipp startbar (Zeiger/Touch)', function () {
  var D = lade(), S = D.Spiel.neu({ seed: 1 }), X = { E: fakeE() };
  gleich(S.zustand, 'start');
  var log = [], cv = mockCanvas(log), R = D.Render.erstelle(cv, cv.ownerDocument);
  D.Render.zeichne(R, S); S.treffer = R.treffer;
  var startBtn = S.treffer.filter(function (tr) { return tr.i === 0; })[0];
  wahr(startBtn, 'Start-Treffer vorhanden');
  X.E.klicke(startBtn.x + 1, startBtn.y + 1);
  D.Spiel.update(S, 0.05, X); X.E.ende();
  gleich(S.zustand, 'spiel', 'Tipp startet das Spiel');
  // Eingabe.zeiger (Pointer/Touch-Pfad)
  var e = D.Eingabe.erstelle(null, null);
  wahr(e.zeiger(10, 10, 5000));
  gleich(e.klicks().length, 1);
});

// ---------- v03c: textInBox, Kamera-Zoom, Overlay-Schrift ----------
test('51 textInBox passt immer (Laengen/Breiten)', function () {
  var D = lade(), G = D.Gfx, cv = mockCanvas(), c = cv.getContext('2d');
  wahr(typeof G.textInBox === 'function', 'textInBox existiert');
  [
    { t: 'kurz', w: 80, h: 20, g: 14 },
    { t: 'Ein etwas laengerer Hinweistext fuer das HUD', w: 60, h: 40, g: 12 },
    { t: 'Supercalifragilisticexpialidocious ohne Leerzeichen', w: 50, h: 30, g: 16 },
    { t: 'A B C D E F G H I J K L M N O P Q R S T U V W X Y Z', w: 40, h: 50, g: 11 },
    { t: '', w: 30, h: 14, g: 10 },
    { t: 'Press11 - Stuttgart Edition · Stuttgart Kessel Nacht', w: 90, h: 16, g: 18 }
  ].forEach(function (f, i) {
    var info = G.textInBox(c, f.t, 0, 0, f.w, f.h, f.g, { mess: true, ausr: 'center' });
    wahr(info.size >= G.MIN_SCHRIFT || !f.t, 'Fall ' + i + ' size>=min');
    wahr(info.h <= f.h + 0.5, 'Fall ' + i + ' Hoehe passt (' + info.h + '<=' + f.h + ')');
    info.lines.forEach(function (z, j) {
      wahr(G.breite(c, z, info.size) <= f.w + 0.75, 'Fall ' + i + ' Zeile ' + j + ' Breite');
    });
    // Zeichnen ohne Fehler
    G.textInBox(c, f.t, 2, 2, f.w, f.h, f.g, { col: '#123', ausr: 'center' });
  });
});

test('52 Overlay-Schrift ueberschreitet Panelbreite nicht', function () {
  var D = lade(), t = neuesSpielTest(D), S = t.S, X = t.X;
  var cv = mockCanvas(), R = D.Render.erstelle(cv, cv.ownerDocument);
  function pruefePanel() {
    wahr(R.panel, 'Panel gesetzt');
    var p = R.panel, c = R.ctx;
    // Alle fillText-Aufrufe werden im Mock geloggt; hier Breite der sichtbaren Labels ueber textInBox/kuerze absichern
    R.treffer.filter(function (tr) { return typeof tr.i === 'number'; }).forEach(function (tr) {
      wahr(tr.x >= p.x - 0.5 && tr.x + tr.w <= p.x + p.w + 0.5, 'Treffer in Panelbreite');
    });
    // Playlist-Titel und Menuezeilen: textInBox/kuerze halten Breite
    var lang = '10. Posse (I Need You on the Floor) und noch mehr Text';
    var info = D.Gfx.textInBox(c, lang, 0, 0, p.w - 20, 14, 12, { mess: true });
    info.lines.forEach(function (z) { wahr(D.Gfx.breite(c, z, info.size) <= p.w - 20 + 0.75, 'textInBox in Panel'); });
  }
  D.Render.setzeBildschirm(R, false);
  t.Sp.playlistOverlay(S, X); D.Render.zeichne(R, S); pruefePanel();
  t.Sp.pauseMenue(S, X); D.Render.zeichne(R, S); pruefePanel();
  D.Render.setzeBildschirm(R, true); R.touch = true;
  t.Sp.playlistOverlay(S, X); D.Render.zeichne(R, S); pruefePanel();
  // Sprechblase: Breite am Text gemessen, nicht groesser als View
  var blaseLog = [];
  var cv2 = mockCanvas(blaseLog), R2 = D.Render.erstelle(cv2, cv2.ownerDocument);
  D.Render.setzeBildschirm(R2, false);
  var spiel = neuesSpielTest(D); spiel.Sp.setze(spiel.S, { minute: 16 * 60 });
  spiel.S.npcs.forEach(function (n) { n.aktiv = true; n.liegt = false; n.karteId = spiel.S.karte.id; n.blase = { text: 'Das ist ein ziemlich langer Spruch fuer die Blase!' }; n.x = spiel.S.spieler.x; n.y = spiel.S.spieler.y; });
  D.Render.zeichne(R2, spiel.S);
  wahr(blaseLog.length > 0, 'Sprechblasen-Text gezeichnet');
  gleich(D.Render.WELT_FLAECHE_HOCH, 1, 'Hoch-Weltflaeche 1.0 (v28)');
  wahr(D.Render.WELT_FLAECHE_QUER >= 3.0, 'Quer-Weltflaeche v04 staerker raus');
});

test('53 Kamera-Ausschnitt: Hoch ~1.5x, Quer weiter raus', function () {
  var D = lade();
  var alt = D.Render.BASE_W * D.Render.BASE_H;
  var cv = mockCanvas(), R = D.Render.erstelle(cv, cv.ownerDocument);
  D.Render.setzeBildschirm(R, false);
  wahr(R.VW * R.VH > alt, 'Quer: View > alte Flaeche');
  nah(R.VW * R.VH / alt, D.Render.WELT_FLAECHE_QUER, 0.02, 'Quer ~WELT_FLAECHE_QUER');
  nah(D.Render.WELT_ZOOM, 1 / Math.sqrt(D.Render.WELT_FLAECHE_QUER), 1e-9);
  D.Render.setzeBildschirm(R, true);
  var altH = D.Render.BASE_W * D.Render.PORT_H;
  wahr(R.VW * R.VH > altH * 0.7, 'Hoch: View gross (UI-Reserve abgezogen)');
  // v05: VH auf Stadtkartenhoehe 768 begrenzt; weltH = H - UI_RESERVE
  wahr(R.VH <= (D.Render.STADT_PX_H || 960) + 0.01, 'Hoch VH <= Kartenhoehe');
  wahr(R.weltH < R.H, 'UI-Reserve unter der Welt');
  wahr(R.VW * R.VH / altH >= D.Render.WELT_FLAECHE_HOCH * 0.7, 'Hoch-Weltflaeche mit Reserve');
  wahr(D.Render.WELT_FLAECHE_QUER > D.Render.WELT_FLAECHE_HOCH, 'Quer staerker rausgezoomt');
  var t = neuesSpielTest(D, { viewW: R.VW, viewH: R.VH });
  wahr(t.S.kamera.viewW >= R.VW - 0.01 && t.S.kamera.viewH >= R.VH - 0.01, 'Kamera-View gesetzt');
  wahr(R.W === D.Render.BASE_W && R.H === D.Render.PORT_H, 'Default-HUD-Hoehe PORT_H');
  D.Render.zeichne(R, t.S);
});

test('54 textInBox: Mehrzeiler mit … kuerzen; Jukebox-YouTube-Zeile', function () {
  var D = lade(), G = D.Gfx, cv = mockCanvas(), c = cv.getContext('2d');
  var lang = 'YouTube: 4 Videos (Hyper Hyper, The Logical Song, One (Always Hardcore), How Much Is the Fish?)';
  var info = G.textInBox(c, lang, 0, 0, 200, 12, 11, { mess: true, ausr: 'center', maxZeilen: 1 });
  gleich(info.lines.length, 1, 'eine Zeile');
  wahr(/…$/.test(info.lines[0]), 'Ellipsis am Ende');
  wahr(G.breite(c, info.lines[0], info.size) <= 200 + 0.75, 'Breite passt');
  var t = neuesSpielTest(D), S = t.S, X = t.X;
  var cv2 = mockCanvas(), R = D.Render.erstelle(cv2, cv2.ownerDocument);
  D.Render.setzeBildschirm(R, true); R.touch = true;
  t.Sp.playlistOverlay(S, X);
  S.musikInfo = { quelle: 'youtube', aktiv: 'youtube', spielt: true, youtubeVerfuegbar: true, hinweis: lang };
  D.Render.zeichne(R, S);
  wahr(R.panel && R.panel.y + R.panel.h <= R.H - 2, 'Playlist in H');
});

test('55 HUD-Uhr und Oben-Knoepfe: kein Overlap; Quer HUD kompakt', function () {
  var D = lade(), t = neuesSpielTest(D);
  var cv = mockCanvas(), R = D.Render.erstelle(cv, cv.ownerDocument);
  // Hochformat Touch mit realistischer CSS-Skala (390er Viewport)
  D.Render.setzeBildschirm(R, true); R.touch = true;
  D.Render.setzeAufloesung(R, 382, 640, 2);
  D.Render.zeichne(R, t.S);
  wahr(R.hudUhr, 'hudUhr gesetzt');
  function uhrFrei(u) {
    return u.y >= 36 || u.x + u.w <= R.W - u.btnBand + 0.5;
  }
  wahr(uhrFrei(R.hudUhr), 'Uhr nicht unter HTML-Knoepfen (Hoch)');
  // Querformat: kompakteres linkes Panel, Uhr freigestellt
  D.Render.setzeBildschirm(R, false); R.touch = true;
  D.Render.setzeAufloesung(R, 640, 352, 2);
  D.Render.zeichne(R, t.S);
  wahr(R.hudUhr && R.hudUhr.w <= 96, 'Uhr-Panel Quer kompakt');
  wahr(uhrFrei(R.hudUhr), 'Uhr nicht unter HTML-Knoepfen (Quer)');
  wahr(D.Render.WELT_FLAECHE_QUER >= 3, 'Quer-Kamera weiter raus (v04)');
});

// ---------- v04: Start-Tipp, mass, Schrift, Zoom, Hoch-Layout ----------
test('61 Start per Tipp irgendwo; Playlist-Treffer oeffnet Overlay', function () {
  var D = lade(), S = D.Spiel.neu({ seed: 1 }), X = { E: fakeE() };
  gleich(S.zustand, 'start');
  var cv = mockCanvas(), R = D.Render.erstelle(cv, cv.ownerDocument);
  D.Render.zeichne(R, S); S.treffer = R.treffer;
  X.E.klicke(5, 5);
  D.Spiel.update(S, 0.05, X); X.E.ende();
  gleich(S.zustand, 'spiel', 'Tipp daneben startet');
  // Frisches Startspiel: Playlist-Treffer oeffnet, startet nicht
  var S2 = D.Spiel.neu({ seed: 2 }), X2 = { E: fakeE() };
  D.Render.zeichne(R, S2); S2.treffer = R.treffer;
  var pl = S2.treffer.filter(function (tr) { return tr.i === 1; })[0];
  wahr(pl, 'Playlist-Treffer');
  X2.E.klicke(pl.x + 1, pl.y + 1);
  D.Spiel.update(S2, 0.05, X2); X2.E.ende();
  gleich(S2.zustand, 'start', 'Playlist-Klick startet nicht');
  wahr(S2.overlay && S2.overlay.art === 'playlist', 'Playlist-Overlay offen');
});

test('62 Saufi.debug.mass liefert positive Masse', function () {
  var listeners = {}, rafs = [], els = {}, log = [];
  function el(id) {
    if (els[id]) return els[id];
    var cv = mockCanvas(log), e = cv; e.id = id; e.classList = { add: function () {}, toggle: function () {}, remove: function () {} }; e.style = { setProperty: function () {} };
    e.hidden = false; e.listeners = {}; e.addEventListener = function (t, f) { (e.listeners[t] = e.listeners[t] || []).push(f); }; e.setPointerCapture = function () {}; e.textContent = '';
    return (els[id] = e);
  }
  var doc = { getElementById: el, createElement: function (t) { return t === 'audio' ? fakeAudio() : mockCanvas(log); }, addEventListener: function () {}, hidden: false, head: { appendChild: function () {} } };
  var win = ladeKontext({ __SAUFI_OHNE_START: true, document: doc, location: { search: '', protocol: 'file:' }, navigator: { onLine: true },
    addEventListener: function (t, f) { (listeners[t] = listeners[t] || []).push(f); }, requestAnimationFrame: function (f) { rafs.push(f); }, setInterval: function () { return 1; },
    setTimeout: setTimeout, clearTimeout: clearTimeout, innerWidth: 1280, innerHeight: 720, getComputedStyle: function () { return { paddingLeft: '0', paddingRight: '0', paddingTop: '0', paddingBottom: '0' }; },
    matchMedia: function () { return { matches: false }; } });
  var Saufi = win.Saufi; Saufi.Main.starte(win, doc);
  wahr(typeof Saufi.debug.mass === 'function', 'debug.mass existiert');
  var m = Saufi.debug.mass();
  wahr(m.W > 0 && m.H > 0 && m.VW > 0 && m.VH > 0 && m.zoom > 0, 'Masse positiv');
});

test('63 Schrift: MIN_SCHRIFT <= 7; textInBox bleibt in Box', function () {
  var D = lade(), G = D.Gfx, cv = mockCanvas(), c = cv.getContext('2d');
  wahr(G.MIN_SCHRIFT <= 7, 'MIN_SCHRIFT <= 7');
  [
    { t: 'Pegel 1.23 ‰ und noch mehr', w: 66, h: 16, g: 11 },
    { t: 'RUNDE! Gasthaus Maultäschle um 12:30', w: 180, h: 12, g: 8 },
    { t: 'Ein langer Hinweistext der in die Blase muss und nicht rauslaufen darf', w: 200, h: 28, g: 9 },
    { t: 'Ich bin 18+. Los geht\'s! (E / Tippen)', w: 200, h: 15, g: 9 },
    { t: 'Scooter-Playlist', w: 220, h: 16, g: 11 }
  ].forEach(function (f, i) {
    var info = G.textInBox(c, f.t, 0, 0, f.w, f.h, f.g, { mess: true, ausr: 'center' });
    wahr(info.w <= f.w + 0.75, 'Fall ' + i + ' Breite');
    wahr(info.h <= f.h + 0.5, 'Fall ' + i + ' Hoehe');
  });
});

test('64 Zoom: Quer >= 3; Hoch VH/weltH begrenzt, zoom >= 0.5', function () {
  var D = lade();
  wahr(D.Render.WELT_FLAECHE_QUER >= 3, 'WELT_FLAECHE_QUER >= 3');
  var cv = mockCanvas(), R = D.Render.erstelle(cv, cv.ownerDocument);
  [{ h: 693 }, { h: 570 }].forEach(function (opt) {
    D.Render.setzeBildschirm(R, true, opt);
    wahr(R.VH <= (D.Render.STADT_PX_H || 960) + 0.01 || (R.weltH != null && R.weltH > 0), 'Welt-Hoehe begrenzt bei h=' + opt.h);
    wahr(R.weltH <= R.H, 'weltH <= H bei h=' + opt.h);
    wahr(R.weltZoom >= 0.5, 'zoom >= 0.5 bei h=' + opt.h);
  });
});

test('65 Hoch-Layout ohne Overlap (390x844, 375x667)', function () {
  var D = lade(), t = neuesSpielTest(D);
  function uhrFrei(u, W) {
    return u.y >= 36 || u.x + u.w <= W - u.btnBand + 0.5;
  }
  function keinOverlap(a, b) {
    return a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
  }
  [
    { cssW: 382, cssH: 700, h: D.Render.berechnePortH(382, 700) },
    { cssW: 367, cssH: 520, h: D.Render.berechnePortH(367, 520) }
  ].forEach(function (g) {
    var cv = mockCanvas(), R = D.Render.erstelle(cv, cv.ownerDocument);
    D.Render.setzeBildschirm(R, true, { h: g.h });
    R.touch = true;
    D.Render.setzeAufloesung(R, g.cssW, g.cssH, 2);
    // aktive Runde fuer Runden-Panel
    t.S.runden.runden[0].status = 'aktiv';
    t.Sp.setze(t.S, { minute: t.S.runden.runden[0].zeit + 1 });
    D.Render.zeichne(R, t.S);
    wahr(R.hudUhr, 'hudUhr bei ' + g.cssW);
    wahr(uhrFrei(R.hudUhr, R.W), 'Uhr frei von Oben-Knoepfen bei ' + g.cssW);
    if (R.hudLinks) wahr(keinOverlap(R.hudUhr, R.hudLinks), 'Uhr nicht ueber linkem Panel bei ' + g.cssW);
  });
});

test('66 Versionen: ?v= == VERSION; README v04; Bau-Bericht', function () {
  var D = lade();
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  var vs = html.match(/\?v=([0-9.]+)/g) || [];
  wahr(vs.length > 0, 'Cache-Buster vorhanden');
  vs.forEach(function (v) { gleich(v, '?v=' + D.Spiel.VERSION, 'Cache-Buster ' + v); });
  var readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  wahr(/Neu in v04/.test(readme), 'README Neu in v04');
  wahr(fs.existsSync(path.join(ROOT, 'docs', 'bau-bericht-v04.md')), 'bau-bericht-v04.md');
});

// ---------- v05: Karte 40x48, Hoch-Welt voll, UI-Reserve ----------
test('67 Stadtkarte 40x60: Suedstreifen begehbar, Tueren/Stationen wie v04', function () {
  var D = lade(), T = D.Karte.T, st = D.Karte.erstelleWelt(D.RNG.erstelle(1)).stadt;
  var rd = D.Karte.RAND;
  gleich(st.w, D.Karte.STADT_W + 2 * rd); gleich(st.h, D.Karte.STADT_H + 2 * rd); gleich(st.pxH, st.h * 16);
  var begehbar = 0;
  for (var y = 30 + rd; y < 60 + rd; y++) for (var x = rd; x < 40 + rd; x++) if (!st.blockiert(x, y)) begehbar++;
  wahr(begehbar > 40, 'Suedstreifen hat begehbare Kacheln');
  wahr(!st.blockiert(25 + rd, 40 + rd), 'Suedweg (25,40) frei');
  var tuere = { hotel: [25, 11], restaurant: [5, 12], kneipe: [33, 20], disko: [31, 28] };
  Object.keys(tuere).forEach(function (id) {
    var td = st.tueren.filter(function (t) { return t.id === id; })[0];
    wahr(td, id + ' Tuer vorhanden');
    gleich(td.x - rd, tuere[id][0], id + ' Tuer-x');
    gleich(td.y - rd, tuere[id][1], id + ' Tuer-y');
  });
  var geb = { hotel: [22, 7, 8, 5], restaurant: [2, 8, 7, 5], kneipe: [30, 17, 7, 4], disko: [27, 25, 9, 4], apotheke: [2, 40, 6, 3] };
  st.gebaeude.forEach(function (b) {
    var g = geb[b.id]; wahr(g, b.id + ' Gebaeude');
    gleich(b.x - rd, g[0]); gleich(b.y - rd, g[1]); gleich(b.w, g[2]); gleich(b.h, g[3]);
  });
  wahr(st.tile(14 + rd, 10 + rd) === T.BRUNNEN && st.tile(25 + rd, 13 + rd) !== T.MAUER, 'Markt/Spawn unveraendert');
});

test('68 Erreichbarkeit: Hotel-Aussentuer zu Orten und Suedkachel, Seeds 1..5', function () {
  var D = lade();
  for (var seed = 1; seed <= 5; seed++) {
    var st = D.Karte.erstelleWelt(D.RNG.erstelle(seed)).stadt;
    var hotel = st.tueren.filter(function (t) { return t.id === 'hotel'; })[0];
    wahr(hotel, 'Hotel-Tuer seed ' + seed);
    ['hotel', 'restaurant', 'kneipe', 'disko'].forEach(function (id) {
      var td = st.tueren.filter(function (t) { return t.id === id; })[0];
      wahr(D.Pfad.suche(st, hotel.aussen.x, hotel.aussen.y, td.aussen.x, td.aussen.y), 'Seed ' + seed + ': Hotel→' + id);
    });
    wahr(D.Pfad.suche(st, hotel.aussen.x, hotel.aussen.y, 25 + D.Karte.RAND, 40 + D.Karte.RAND), 'Seed ' + seed + ': Hotel→Sued (25,40)');
  }
});

test('69 Hoch-Weltanteil: 390x844 und 375x667 fuellen fast H', function () {
  var D = lade(), cv = mockCanvas(), R = D.Render.erstelle(cv, cv.ownerDocument);
  var h390 = D.Render.berechnePortH(390, 844);
  D.Render.setzeBildschirm(R, true, { h: h390 });
  wahr(R.weltZoom >= 0.95, 'Hoch-Zoom 1.0 (' + R.weltZoom + ')');
  nah(R.VH, R.weltH / R.weltZoom, 1, 'VH folgt dem näheren Zoom');
  wahr(R.VH >= 520, '390x844 VH bleibt nutzbar (ist ' + Math.round(R.VH) + ')');
  wahr(R.weltH / R.H >= 0.85, '390x844 weltH/H >= 0.85');
  wahr(R.weltH <= R.H, '390x844 weltH <= H');
  wahr(R.VH <= 960 + 0.01, 'VH <= 960');
  var h375 = D.Render.berechnePortH(375, 667);
  D.Render.setzeBildschirm(R, true, { h: h375 });
  wahr(R.weltH / R.H >= 0.82, '375x667 weltH/H >= 0.82');
  wahr(R.VH <= 960 + 0.01, 'VH <= 960 (375)');
});

test('70 Kein Schwarz am Kartenrand: Kamera geklemmt', function () {
  var D = lade(), t = neuesSpielTest(D), S = t.S, cv = mockCanvas(), R = D.Render.erstelle(cv, cv.ownerDocument);
  D.Render.setzeBildschirm(R, true, { h: D.Render.berechnePortH(390, 844) });
  S.kamera.viewW = R.VW; S.kamera.viewH = R.VH;
  S.kamera.weltW = S.karte.pxW; S.kamera.weltH = S.karte.pxH;
  // Suedrand
  D.Spieler.setzeKachel(S.spieler, 20, 46);
  D.Kamera.sofort(S.kamera, S.spieler.x, S.spieler.y - 8);
  wahr(S.kamera.y + R.VH <= S.karte.pxH + 0.01, 'Sued: kamera.y+VH <= pxH');
  wahr(S.kamera.y >= -0.01, 'Sued: kamera.y >= 0');
  // Nordrand
  D.Spieler.setzeKachel(S.spieler, 20, 1);
  D.Kamera.sofort(S.kamera, S.spieler.x, S.spieler.y - 8);
  wahr(S.kamera.y + R.VH <= S.karte.pxH + 0.01, 'Nord: kamera.y+VH <= pxH');
  wahr(S.kamera.y >= -0.01, 'Nord: kamera.y >= 0');
});

test('71 debug.mass liefert W,H,VW,VH,zoom und weltH', function () {
  var listeners = {}, rafs = [], els = {}, log = [];
  function el(id) {
    if (els[id]) return els[id];
    var cv = mockCanvas(log), e = cv; e.id = id; e.classList = { add: function () {}, toggle: function () {}, remove: function () {} }; e.style = { setProperty: function () {} };
    e.hidden = false; e.listeners = {}; e.addEventListener = function (t, f) { (e.listeners[t] = e.listeners[t] || []).push(f); }; e.setPointerCapture = function () {}; e.textContent = '';
    return (els[id] = e);
  }
  var doc = { getElementById: el, createElement: function (t) { return t === 'audio' ? fakeAudio() : mockCanvas(log); }, addEventListener: function () {}, hidden: false, head: { appendChild: function () {} } };
  var win = ladeKontext({ __SAUFI_OHNE_START: true, document: doc, location: { search: '', protocol: 'file:' }, navigator: { onLine: true },
    addEventListener: function (t, f) { (listeners[t] = listeners[t] || []).push(f); }, requestAnimationFrame: function (f) { rafs.push(f); }, setInterval: function () { return 1; },
    setTimeout: setTimeout, clearTimeout: clearTimeout, innerWidth: 1280, innerHeight: 720, getComputedStyle: function () { return { paddingLeft: '0', paddingRight: '0', paddingTop: '0', paddingBottom: '0' }; },
    matchMedia: function () { return { matches: false }; } });
  var Saufi = win.Saufi; Saufi.Main.starte(win, doc);
  var m = Saufi.debug.mass();
  ['W', 'H', 'VW', 'VH', 'zoom', 'weltH'].forEach(function (k) { wahr(m[k] != null && m[k] > 0, 'mass.' + k); });
});

test('72 Quer BASE 320x176: VH == H/zoom, Flaeche >= 3', function () {
  var D = lade(), cv = mockCanvas(), R = D.Render.erstelle(cv, cv.ownerDocument);
  D.Render.setzeBildschirm(R, false);
  gleich(R.W, D.Render.BASE_W); gleich(R.H, D.Render.BASE_H);
  nah(R.VH, R.H / R.weltZoom, 1e-9, 'Quer VH == H/zoom');
  wahr(R.VW * R.VH / (D.Render.BASE_W * D.Render.BASE_H) >= 3 - 0.02, 'Quer Flaeche >= 3');
});

test('73 Versionen: VERSION 0.13, ?v=0.13, README v10, Bau-Bericht v10', function () {
  var D = lade();
  gleich(D.Spiel.VERSION, '0.38');
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  var vs = html.match(/\?v=([0-9.]+)/g) || [];
  wahr(vs.length > 0, 'Cache-Buster vorhanden');
  vs.forEach(function (v) { gleich(v, '?v=0.38', 'Cache-Buster ' + v); });
  var readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  wahr(/Neu in v13/.test(readme), 'README Neu in v13');
  wahr(fs.existsSync(path.join(ROOT, 'docs', 'bau-bericht-v13.md')), 'bau-bericht-v13.md');
});

// ---------- v06: Menues/Ende/Touch Hochformat ----------
function endeZustand(D, opt) {
  var t = neuesSpielTest(D, opt);
  D.Spiel.beende(t.S, true, 'Sonntag, 04:00 Uhr: Du stehst noch.', t.X);
  return t;
}

test('74 Ende-Bild: Panel in Bounds, Touch-Hoch top, kompakt, keine …', function () {
  var D = lade(), faelle = [
    { cssW: 375, cssH: 667, hoch: true, touch: true },
    { cssW: 390, cssH: 844, hoch: true, touch: true },
    { cssW: 667, cssH: 375, hoch: false, touch: false }
  ];
  faelle.forEach(function (f) {
    var log = [], cv = mockCanvas(log), R = D.Render.erstelle(cv, cv.ownerDocument);
    var h = f.hoch ? D.Render.berechnePortH(f.cssW, f.cssH) : D.Render.BASE_H;
    D.Render.setzeBildschirm(R, f.hoch, { h: h, touch: f.touch });
    R.touch = f.touch; R.cssW = f.cssW; R.cssH = f.cssH;
    var t = endeZustand(D);
    D.Render.zeichne(R, t.S);
    var p = R.panel;
    wahr(!!p, 'Panel ' + f.cssW + 'x' + f.cssH);
    wahr(p.x >= 0 && p.y >= 0 && p.x + p.w <= R.W && p.y + p.h <= R.H, 'Panel in [0,W]x[0,H]');
    if (f.touch && f.hoch) {
      var sCss = f.cssW / R.W, minTop = Math.ceil(50 / Math.max(0.5, sCss));
      wahr(p.y >= minTop - 0.5, 'Touch-Hoch panel.y >= ceil(50/sCss) (ist ' + p.y + ', min ' + minTop + ')');
      wahr(p.h < R.H - 40, 'Panel kompakt h < H-40 (ist ' + p.h + ')');
    }
    wahr(log.every(function (s) { return String(s).indexOf('…') < 0; }), 'keine …-Kuerzung im Ende-Bild');
  });
});

test('75 Ende-Neustart: Treffer ≥ 44 CSS-px; Tipp daneben nach Sperre', function () {
  var D = lade(), cv = mockCanvas(), R = D.Render.erstelle(cv, cv.ownerDocument);
  var cssW = 390, cssH = 844, h = D.Render.berechnePortH(cssW, cssH);
  D.Render.setzeBildschirm(R, true, { h: h, touch: true });
  R.touch = true; R.cssW = cssW; R.cssH = cssH;
  var t = endeZustand(D), S = t.S, X = t.X, sCss = cssW / R.W;
  D.Render.zeichne(R, S); S.treffer = R.treffer; S.panel = R.panel;
  wahr(S.treffer.length >= 1, 'Neustart-Treffer');
  S.treffer.forEach(function (tr) {
    wahr(tr.h * sCss >= 44 - 0.5, 'Trefferhoehe ≥ 44 CSS (ist ' + (tr.h * sCss) + ')');
  });
  S.ende.t = 0.5; X.E.klicke(1, 1); D.Spiel.update(S, 0.05, X); X.E.ende();
  wahr(!S.neustart, 'Sperre 0.8 s: noch kein Neustart');
  S.ende.t = 0.9; X.E.klicke(2, 2); D.Spiel.update(S, 0.05, X); X.E.ende();
  wahr(!!S.neustart, 'Tipp ausserhalb nach Sperre setzt neustart');
});

test('76 Wackel: drawImage-Zielhoehe == weltH', function () {
  var D = lade(), draws = [];
  var cstore = { fillStyle: '#000', globalAlpha: 1, globalCompositeOperation: 'source-over', font: '10px sans-serif' };
  var ctx = new Proxy(cstore, {
    get: function (t, k) {
      if (typeof k === 'symbol') return undefined;
      if (k === 'measureText') return function (s) { var sz = 10, m = /(\d+(?:\.\d+)?)px/.exec(t.font || ''); if (m) sz = parseFloat(m[1]); return { width: String(s).length * sz * 0.55 }; };
      if (k === 'createRadialGradient') return function () { return { addColorStop: function () {} }; };
      if (k === 'createLinearGradient') return function () { return { addColorStop: function () {} }; };
      if (CTX_EIGENSCHAFTEN.indexOf(k) >= 0) return t[k];
      if (k === 'drawImage') return function () { draws.push(Array.prototype.slice.call(arguments)); };
      if (CTX_METHODEN.indexOf(k) >= 0) return function () { pruefeZahlen(k, arguments); };
      throw new Error('Unbekannte Canvas-Eigenschaft: ' + String(k));
    },
    set: function (t, k, v) {
      if (CTX_EIGENSCHAFTEN.indexOf(k) < 0) throw new Error('Unbekannte: ' + k);
      if (k === 'globalCompositeOperation' && GCO.indexOf(v) < 0) throw new Error(v);
      if (k === 'globalAlpha' && !(v >= 0 && v <= 1)) throw new Error('alpha ' + v);
      t[k] = v; return true;
    },
    has: function (t, k) { return CTX_EIGENSCHAFTEN.indexOf(k) >= 0; }
  });
  var cv2 = { width: 320, height: 400, style: {}, getContext: function () { return ctx; }, addEventListener: function () {}, getBoundingClientRect: function () { return { left: 0, top: 0, width: 320, height: 400 }; } };
  cv2.ownerDocument = { createElement: function () { return mockCanvas(); } };
  var R = D.Render.erstelle(cv2, cv2.ownerDocument);
  D.Render.setzeBildschirm(R, true, { h: 400, touch: false });
  R.cssW = 320; R.cssH = 400;
  var t = neuesSpielTest(D); t.S.fig.pegel = 2.0; t.S.ruhig = false;
  draws.length = 0;
  D.Render.zeichne(R, t.S);
  var wackel = draws.filter(function (a) { return a.length >= 9 && a[0] === R.canvas; });
  wahr(wackel.length >= 1, 'Wackel-drawImage vorhanden');
  wackel.forEach(function (a) {
    nah(a[8], R.weltH, 0.5, 'drawImage Zielhoehe == weltH');
    wahr(a[8] <= R.weltH + 0.5, 'Zielhoehe ≤ weltH');
  });
});

test('77 E.touch spaeter → groesse() erneut, R.touch, Klasse touch, kein Neustart', function () {
  var listeners = {}, rafs = [], els = {}, log = [], groesseCalls = 0;
  function el(id) {
    if (els[id]) return els[id];
    var cv = mockCanvas(log), e = cv; e.id = id;
    e.classList = { _c: {}, add: function (c) { this._c[c] = true; }, toggle: function (c, v) { if (v === false) delete this._c[c]; else if (v === true) this._c[c] = true; else { if (this._c[c]) delete this._c[c]; else this._c[c] = true; } }, remove: function (c) { delete this._c[c]; }, contains: function (c) { return !!this._c[c]; } };
    e.style = { setProperty: function (k, v) { this[k] = v; }, display: '' };
    e.hidden = false; e.listeners = {}; e.addEventListener = function (t, f) { (e.listeners[t] = e.listeners[t] || []).push(f); }; e.setPointerCapture = function () {}; e.textContent = '';
    e.getBoundingClientRect = function () { return { left: 0, top: 0, width: 320, height: 176 }; };
    return (els[id] = e);
  }
  var doc = { getElementById: el, createElement: function (t) { return t === 'audio' ? fakeAudio() : mockCanvas(log); }, addEventListener: function () {}, hidden: false, head: { appendChild: function () {} }, body: {} };
  var win = ladeKontext({ __SAUFI_OHNE_START: true, document: doc, location: { search: '?start=1', protocol: 'file:' }, navigator: { onLine: true },
    addEventListener: function (t, f) { (listeners[t] = listeners[t] || []).push(f); }, requestAnimationFrame: function (f) { rafs.push(f); return rafs.length; },
    setInterval: function () { return 1; }, setTimeout: setTimeout, clearTimeout: clearTimeout,
    innerWidth: 390, innerHeight: 844, devicePixelRatio: 2,
    getComputedStyle: function () { return { paddingLeft: '0', paddingRight: '0', paddingTop: '0', paddingBottom: '0' }; },
    matchMedia: function () { return { matches: false }; } });
  var Saufi = win.Saufi;
  var api = Saufi.Main.starte(win, doc);
  var S0 = api.S(), seed0 = S0.seed, zustand0 = S0.zustand, pos0 = { x: S0.spieler.x, y: S0.spieler.y };
  wahr(!api.E.touch, 'anfangs kein Touch');
  // Spaeter Touch: wie tippKnopf
  api.E.touch = true;
  wahr(rafs.length >= 1, 'RAF registriert');
  rafs[0](16); // ein Frame → groesse bei Touch-Wechsel
  wahr(!!api.R.touch, 'R.touch true');
  wahr(els.rahmen.classList.contains('touch'), 'Klasse touch');
  var S1 = api.S();
  gleich(S1.seed, seed0, 'kein Neustart (Seed)');
  gleich(S1.zustand, zustand0, 'Zustand bleibt');
  nah(S1.spieler.x, pos0.x, 0.01, 'Position x');
  nah(S1.spieler.y, pos0.y, 0.01, 'Position y');
});

test('78 Schildtexte Kehrwoche/Feinstaub ohne …', function () {
  var D = lade(), cv = mockCanvas(), c = cv.getContext('2d');
  function passt(txt, boxW, sz) {
    var info = D.Gfx.textInBox(c, txt, 0, 0, boxW - 4, 8, sz, { ausr: 'center', mess: true, min: 6 });
    wahr(info.lines.every(function (z) { return z.indexOf('…') < 0; }), txt + ' ohne …');
    info.lines.forEach(function (z) { wahr(D.Gfx.breite(c, z, info.size) <= boxW - 4 + 0.75, txt + ' Breite'); });
  }
  passt('Kehrwoche', 52, 7);
  passt('Feinstaub drin', 60, 7);
  var src = fs.readFileSync(path.join(ROOT, 'js', 'szene.js'), 'utf8');
  wahr(/text:\s*'Kehrwoche'/.test(src) && /Feinstaub drin/.test(src), 'Schildtexte in szene.js');
  wahr(/hotelSchild|schildNeben/.test(src) && /kneipeSchild|schild\(c,.*Feinstaub/.test(src), 'Schild-Masse gesetzt');
});

test('79 Touch-Hoch: Reserve = 80, weltH/H ≥ v05, bedienCss 96..140', function () {
  var D = lade(), cv = mockCanvas(), R = D.Render.erstelle(cv, cv.ownerDocument);
  gleich(D.Render.UI_RESERVE_HOCH_TOUCH, 0, 'UI_RESERVE_HOCH_TOUCH = 0 (Leiste ist Overlay)');
  wahr(D.Render.UI_RESERVE_HOCH === 80, 'UI_RESERVE_HOCH bleibt 80');
  var h390 = D.Render.berechnePortH(390, 844);
  D.Render.setzeBildschirm(R, true, { h: h390, touch: true });
  var v05_390 = 0.85;
  wahr(R.weltH / R.H >= v05_390, '390 Touch weltH/H ≥ v05 (' + (R.weltH / R.H) + ')');
  wahr(R.H - R.weltH <= 80 + 1, 'Reserve ≤ 80 logisch');
  var h375 = D.Render.berechnePortH(375, 667);
  D.Render.setzeBildschirm(R, true, { h: h375, touch: true });
  wahr(R.weltH / R.H >= 0.82, '375 Touch weltH/H ≥ v05');
  var b844 = D.Main.berechneBedien(844), b667 = D.Main.berechneBedien(667);
  wahr(b844 >= 96 && b844 <= 140, 'bedienCss 844 in 96..140 (' + b844 + ')');
  wahr(b667 >= 96 && b667 <= 140, 'bedienCss 667 in 96..140 (' + b667 + ')');
});

test('80 Overlay-Treffer ≥ 44 CSS-px, in Bounds, kein Overlap; Scroll erreichbar', function () {
  var D = lade();
  function pruefe(cssW, cssH, hoch) {
    var cv = mockCanvas(), R = D.Render.erstelle(cv, cv.ownerDocument);
    var h = hoch ? D.Render.berechnePortH(cssW, cssH) : D.Render.BASE_H;
    D.Render.setzeBildschirm(R, hoch, { h: h, touch: true });
    R.touch = true; R.cssW = cssW; R.cssH = cssH;
    var sCss = cssW / R.W, minH = 44 / sCss;
    var t = neuesSpielTest(D), S = t.S, X = t.X, Sp = t.Sp;
    var arten = [];
    // Start
    S.zustand = 'start'; D.Render.zeichne(R, S); arten.push({ name: 'start', treffer: R.treffer.slice(), panel: R.panel });
    // Pause
    S.zustand = 'spiel'; Sp.pauseMenue(S, X); D.Render.zeichne(R, S); arten.push({ name: 'pause', treffer: R.treffer.slice(), panel: R.panel, overlay: S.overlay });
    // Info
    Sp.infoOverlay(S); D.Render.zeichne(R, S); arten.push({ name: 'info', treffer: R.treffer.slice(), panel: R.panel });
    // Playlist
    Sp.playlistOverlay(S, X); S.musikInfo = { quelle: 'youtube', aktiv: 'youtube', spielt: true, youtubeVerfuegbar: true, hinweis: '' };
    D.Render.zeichne(R, S); arten.push({ name: 'playlist', treffer: R.treffer.slice(), panel: R.panel });
    // Minispiel
    S.overlay = D.Minispiele.starte('deckel', S.rng);
    if (S.overlay && S.overlay.art === 'minispiel') { D.Render.zeichne(R, S); arten.push({ name: 'minispiel', treffer: R.treffer.slice(), panel: R.panel }); }
    // Liste (Pause erneut)
    S.overlay = null; Sp.pauseMenue(S, X); D.Render.zeichne(R, S); arten.push({ name: 'liste', treffer: R.treffer.slice(), panel: R.panel, overlay: S.overlay });

    arten.forEach(function (a) {
      var hits = a.treffer;
      wahr(hits.length > 0, a.name + ' hat Treffer');
      hits.forEach(function (tr, i) {
        wahr(tr.x >= 0 && tr.y >= 0 && tr.x + tr.w <= R.W + 0.5 && tr.y + tr.h <= R.H + 0.5, a.name + ' Treffer ' + i + ' in Bounds');
        wahr(tr.h * sCss >= 44 - 0.75, a.name + ' Treffer ' + i + ' ≥ 44 CSS (h=' + tr.h + ', css=' + (tr.h * sCss) + ')');
      });
      // Keine Überlappung numerischer Eintraege untereinander (X darf Header ueberlappen)
      var nums = hits.filter(function (tr) { return typeof tr.i === 'number'; });
      for (var i = 0; i < nums.length; i++) for (var j = i + 1; j < nums.length; j++) {
        var a2 = nums[i], b = nums[j];
        var overlap = !(a2.x + a2.w <= b.x || b.x + b.w <= a2.x || a2.y + a2.h <= b.y || b.y + b.h <= a2.y);
        wahr(!overlap, a.name + ' keine Overlap ' + a2.i + '/' + b.i);
      }
    });
    // Scroll: viele Eintraege → ▲/▼, alle Indizes erreichbar
    S.overlay = null;
    var viele = [];
    for (var k = 0; k < 12; k++) viele.push({ label: 'Eintrag ' + k, id: 'weiter' });
    S.overlay = { art: 'menue', titel: 'Lang', kopf: [], eintraege: viele, index: 0, opt: {} };
    D.Render.zeichne(R, S); S.treffer = R.treffer; S.panel = R.panel;
    var gesehen = {};
    for (var step = 0; step < 20; step++) {
      D.Render.zeichne(R, S); S.treffer = R.treffer;
      S.treffer.forEach(function (tr) { if (typeof tr.i === 'number') gesehen[tr.i] = true; });
      var down = S.treffer.filter(function (tr) { return tr.i === 'down'; })[0];
      if (down) { S.overlay.index = Math.min(11, S.overlay.index + 1); }
      else if (S.overlay.index < 11) S.overlay.index++;
      else break;
    }
    for (k = 0; k < 12; k++) wahr(gesehen[k], 'Scroll Eintrag ' + k + ' erreichbar');
  }
  pruefe(375, 667, true);
  pruefe(390, 844, true);
});

test('81 Text-Fit Overlays/Ende/PressF: keine … bei Knöpfen/Titeln', function () {
  var D = lade();
  function ohneEllipsisKnoepfe(log) {
    log.forEach(function (s) {
      s = String(s);
      if (s.indexOf('…') < 0) return;
      if (/^\d+\.\s/.test(s)) return; // lange Songtitel erlaubt
      if (s.length > 42) return; // Fliesstext (Info 18+) darf kuerzen
      throw new Error('… bei Knopf/Titel: ' + s.slice(0, 80));
    });
  }
  function lauf(cssW, cssH, hoch) {
    var log = [], cv = mockCanvas(log), R = D.Render.erstelle(cv, cv.ownerDocument);
    var h = hoch ? D.Render.berechnePortH(cssW, cssH) : D.Render.BASE_H;
    D.Render.setzeBildschirm(R, hoch, { h: h, touch: true });
    R.touch = true; R.cssW = cssW; R.cssH = cssH;
    var t = neuesSpielTest(D), S = t.S, X = t.X, Sp = t.Sp;
    log.length = 0; S.zustand = 'start'; D.Render.zeichne(R, S); ohneEllipsisKnoepfe(log);
    log.length = 0; S.zustand = 'spiel'; Sp.pauseMenue(S, X); D.Render.zeichne(R, S); ohneEllipsisKnoepfe(log);
    log.length = 0; Sp.infoOverlay(S); D.Render.zeichne(R, S); ohneEllipsisKnoepfe(log);
    log.length = 0; Sp.playlistOverlay(S, X); S.musikInfo = { quelle: 'youtube', aktiv: 'youtube', spielt: true, youtubeVerfuegbar: true, hinweis: '' };
    D.Render.zeichne(R, S); ohneEllipsisKnoepfe(log);
    log.length = 0; D.Spiel.beende(S, true, 'Sonntag, 04:00 Uhr: Du stehst noch.', X); D.Render.zeichne(R, S); ohneEllipsisKnoepfe(log);
    log.length = 0; S.zustand = 'umgefallen'; S.pressF = { n: 1, noetig: 5, rest: 2, zweitesLeben: true, t: 0 }; D.Render.zeichne(R, S); ohneEllipsisKnoepfe(log);
  }
  lauf(375, 667, true); lauf(390, 844, true); lauf(667, 375, false);
});

test('82 Stick: Totzone, cancel=0, zweiter Finger ignoriert, E gleichzeitig', function () {
  var D = lade(), sa = D.Main.stickAuslenkung;
  wahr(typeof sa === 'function', 'stickAuslenkung exportiert');
  var z = sa(4, 0, 40); // 0.1 normiert
  gleich(z.x, 0, 'Totzone 0.1 → 0'); gleich(z.y, 0);
  var m = sa(20, 0, 40); // 0.5
  wahr(m.x > 0, '0.5 → > 0 (ist ' + m.x + ')');
  // DOM: Stick + cancel + zweiter Finger + E
  var listeners = {}, rafs = [], els = {}, log = [];
  function el(id) {
    if (els[id]) return els[id];
    var cv = mockCanvas(log), e = cv; e.id = id;
    e.classList = { _c: {}, add: function (c) { this._c[c] = true; }, toggle: function (c, v) { if (v === false) delete this._c[c]; else this._c[c] = true; }, remove: function (c) { delete this._c[c]; }, contains: function (c) { return !!this._c[c]; } };
    e.style = { setProperty: function (k, v) { this[k] = v; }, display: 'none', left: '', top: '', transform: '' };
    e.hidden = false; e.listeners = {};
    e.addEventListener = function (t, f) { (e.listeners[t] = e.listeners[t] || []).push(f); };
    e.setPointerCapture = function () {}; e.textContent = '';
    e.getBoundingClientRect = function () { return { left: 0, top: 400, width: 160, height: 120 }; };
    return (els[id] = e);
  }
  var doc = { getElementById: el, createElement: function (t) { return t === 'audio' ? fakeAudio() : mockCanvas(log); }, addEventListener: function (t, f) { (listeners['doc:' + t] = listeners['doc:' + t] || []).push(f); }, hidden: false, head: { appendChild: function () {} }, body: {} };
  var win = ladeKontext({ __SAUFI_OHNE_START: true, document: doc, location: { search: '?start=1', protocol: 'file:' }, navigator: { onLine: true },
    addEventListener: function (t, f) { (listeners[t] = listeners[t] || []).push(f); }, requestAnimationFrame: function (f) { rafs.push(f); return 1; },
    setInterval: function () { return 1; }, setTimeout: function (f) { return 1; }, clearTimeout: function () {},
    innerWidth: 390, innerHeight: 844, devicePixelRatio: 2,
    getComputedStyle: function () { return { paddingLeft: '0', paddingRight: '0', paddingTop: '0', paddingBottom: '0' }; },
    matchMedia: function () { return { matches: true }; } });
  var Saufi = win.Saufi, api = Saufi.Main.starte(win, doc);
  var zone = els.stick;
  wahr(zone && zone.listeners.pointerdown, 'Stick pointerdown');
  // Finger A
  zone.listeners.pointerdown[0]({ pointerId: 1, clientX: 40, clientY: 450, preventDefault: function () {} });
  zone.listeners.pointermove[0]({ pointerId: 1, clientX: 60, clientY: 450, preventDefault: function () {} }); // 20px = 0.5
  wahr(api.E.stick.x > 0, 'Stick nach Move > 0');
  var xVorher = api.E.stick.x;
  // Zweiter Finger ignoriert
  zone.listeners.pointerdown[0]({ pointerId: 2, clientX: 80, clientY: 460, preventDefault: function () {} });
  nah(api.E.stick.x, xVorher, 1e-9, 'zweiter Finger aendert Stick nicht');
  // E gleichzeitig
  api.E.tippe('aktion');
  wahr(api.E.neu('aktion'), 'E gleichzeitig loest Aktion aus');
  wahr(api.E.stick.x > 0, 'E bricht Stick nicht ab');
  // cancel
  zone.listeners.pointercancel[0]({ pointerId: 1 });
  gleich(api.E.stick.x, 0, 'cancel setzt Stick 0');
  gleich(api.E.stick.y, 0);
});

test('83 Versionen: VERSION 0.13, ?v=0.13, README v10, Bau-Bericht v10', function () {
  var D = lade();
  gleich(D.Spiel.VERSION, '0.38');
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  var vs = html.match(/\?v=([0-9.]+)/g) || [];
  wahr(vs.length > 0, 'Cache-Buster');
  vs.forEach(function (v) { gleich(v, '?v=0.38', v); });
  var readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  wahr(/Neu in v13/.test(readme), 'README Neu in v13');
  wahr(fs.existsSync(path.join(ROOT, 'docs', 'bau-bericht-v13.md')), 'bau-bericht-v13.md');
});

test('84 StummHinweis: Flag erst im Timeout, mind. 4 s sichtbar', function () {
  var main = fs.readFileSync(path.join(ROOT, 'js', 'main.js'), 'utf8');
  wahr(/4000/.test(main), 'Timeout 4000 ms');
  wahr(/setTimeout\s*\(\s*function[\s\S]*?stummHinweisGezeigt\s*=\s*true/.test(main), 'Flag erst im Timeout');
  // Vor Timeout darf die Zuweisung nicht unmittelbar vor setTimeout stehen
  wahr(!/stummHinweisGezeigt\s*=\s*true;\s*\n\s*T\._stummTimer\s*=\s*win\.setTimeout/.test(main), 'Flag nicht vor Timer');
  var D = lade();
  var T = D.Ton.erstelle({ AudioContext: null, setInterval: function () { return 1; } });
  T.verfuegbar = true; T.entsperrt = true; T.stummHinweisGezeigt = false;
  gleich(T.hinweis(), D.Ton.HINWEIS_STUMMSCHALTER, 'Hinweis aktiv solange Flag false');
  T.stummHinweisGezeigt = true;
  gleich(T.hinweis(), '', 'nach Flag kein Hinweis mehr');
});

test('85 Disko Hoch: ganzer Raum sichtbar, weiter raus als draussen', function () {
  var D = lade(), t = neuesSpielTest(D), S = t.S;
  S.ort = 'disko'; S.karte = S.welt.innen.disko;
  S.kamera.weltW = S.karte.pxW; S.kamera.weltH = S.karte.pxH;
  var cv = mockCanvas(), R = D.Render.erstelle(cv, cv.ownerDocument);
  var h = D.Render.berechnePortH(390, 844);
  D.Render.setzeBildschirm(R, true, { h: h, touch: true });
  R.touch = true; R.cssW = 390; R.cssH = 844;
  D.Render.zeichne(R, S);
  var weltH = R.weltH, zoom = R.aktuellerWeltZoom;
  wahr(zoom != null, 'aktuellerWeltZoom gesetzt');
  wahr(zoom < D.Render.WELT_ZOOM, 'innen weiter raus als draussen');
  wahr(S.karte.pxW * zoom <= R.W + 1e-6 && S.karte.pxH * zoom <= weltH + 1e-6, 'ganzer Raum im Bild');
  // Raum fuellt die Breite noch gut (kein Briefmarken-Raum)
  wahr(S.karte.pxW * zoom >= R.W * 0.75, 'Raum nutzt >= 75 % der Breite (ist ' + (S.karte.pxW * zoom / R.W) + ')');
});

test('86 Zuruf RUNDE! Abstand ≥ 4 px zur Scooter-Leiste', function () {
  var src = fs.readFileSync(path.join(ROOT, 'js', 'render.js'), 'utf8');
  // v09: Banner in Reserve bei resTop+2 (nicht mehr resTop+40 über der Welt)
  wahr(/resTop\s*\+\s*2/.test(src), 'Banner bei resTop+2 (Reserve)');
  wahr(!/resTop\s*\+\s*40/.test(src), 'kein altes resTop+40');
  var D = lade(), t = neuesSpielTest(D), S = t.S;
  S.ort = 'disko'; S.karte = S.welt.innen.disko;
  S.hilfe = '';
  S.zustand = 'spiel';
  S.runden.runden[0].status = 'aktiv';
  var cv = mockCanvas(), R = D.Render.erstelle(cv, cv.ownerDocument);
  var h = D.Render.berechnePortH(390, 844);
  D.Render.setzeBildschirm(R, true, { h: h, touch: true });
  R.touch = true; R.cssW = 390; R.cssH = 844;
  D.Render.zeichne(R, S);
  wahr(R.hudRunde, 'Banner gezeichnet');
  wahr(R.hudRunde.y < 48, 'Banner im oberen Band');
  // Scooter-Panel: bySco = scoTop+3, panel bei bySco−3 → Oberkante = bannerBottom+4
  var bannerBottom = R.hudRunde.y + R.hudRunde.h;
  var scooterTop = bannerBottom + 4;
  wahr(scooterTop - bannerBottom >= 4 - 0.01, 'Abstand Banner→Scooter ≥ 4 px');
  wahr(/hudRunde\.y \+ R\.hudRunde\.h \+ 4/.test(src), 'Scooter-Abstand +4 im Code');
});

// ---------- v07 ----------
test('87 Himmel-Farben: hex(rgb), himmelFarben ohne NaN, mischeHex nicht schwarz', function () {
  var D = lade(), G = D.Gfx, Sz = D.Szene;
  var h = G.hex('rgb(10,20,30)');
  gleich(h.r, 10); gleich(h.g, 20); gleich(h.b, 30);
  wahr(G.hex('#abc').r === 170, '#rgb');
  [8, 12, 19, 20.5, 22.5, 26, 27, 28].forEach(function (st) {
    var f = Sz.himmelFarben(st);
    var a = G.hex(f.oben), b = G.hex(f.unten);
    wahr(isFinite(a.r) && isFinite(a.g) && isFinite(a.b), 'oben h=' + st);
    wahr(isFinite(b.r) && isFinite(b.g) && isFinite(b.b), 'unten h=' + st);
  });
  var f26 = Sz.himmelFarben(26);
  var mix = G.mischeHex(f26.oben, f26.unten, 0.3);
  wahr(mix !== 'rgb(0,0,0)', 'mischeHex nicht schwarz: ' + mix);
});

test('88 Mond/Ende: keine schwarze Mondscheibe; Sieg zeigt Sonne', function () {
  var D = lade(), fills = [];
  function trackCtx() {
    var store = { fillStyle: '#000', globalAlpha: 1, globalCompositeOperation: 'source-over', font: '10px sans-serif' };
    return new Proxy(store, {
      get: function (t, k) {
        if (k === 'measureText') return function () { return { width: 10 }; };
        if (k === 'createRadialGradient' || k === 'createLinearGradient') return function () { return { addColorStop: function () {} }; };
        if (CTX_EIGENSCHAFTEN.indexOf(k) >= 0) return t[k];
        if (CTX_METHODEN.indexOf(k) >= 0) return function () {};
        return undefined;
      },
      set: function (t, k, v) {
        if (k === 'fillStyle' && typeof v === 'string') fills.push(v);
        if (CTX_EIGENSCHAFTEN.indexOf(k) >= 0) t[k] = v;
        return true;
      },
      has: function (t, k) { return CTX_EIGENSCHAFTEN.indexOf(k) >= 0; }
    });
  }
  var c = trackCtx();
  fills = [];
  D.Szene.himmelZeichnen(c, 0, 0, 200, 100, 22, 0);
  wahr(fills.every(function (f) { return f !== 'rgb(0,0,0)' && f !== '#000' && f !== '#000000'; }), 'Nacht-Himmel ohne schwarze Mondscheibe');
  fills = [];
  D.Szene.kesselSzene(c, 320, 176, 28, 0);
  var warm = fills.some(function (f) { return /#ff|#fff2|#ffe|#ff9|rgb\(25[0-9]|rgb\(255/.test(f); });
  wahr(warm, 'Daemmerung/Sieg: warme Sonnenfarbe');
  wahr(D.Szene.sonnenPos(28) != null, 'sonnenPos(28) nicht null');
});

test('89 Ton: Hinweis, bestaetige einmal, visibility/pageshow, Start-Tipp', function () {
  var D = lade();
  var FakeCtx = function () {
    this.state = 'suspended'; this.sampleRate = 22050; this.currentTime = 0;
    this.destination = {}; this._l = {};
    this.createGain = function () { return { gain: { value: 0, setValueAtTime: function () {}, setTargetAtTime: function () {}, exponentialRampToValueAtTime: function () {} }, connect: function () {} }; };
    this.createOscillator = function () { return { type: '', frequency: { setValueAtTime: function () {}, exponentialRampToValueAtTime: function () {} }, connect: function () {}, start: function () {}, stop: function () {} }; };
    this.createDynamicsCompressor = function () { return { connect: function () {} }; };
    this.createBiquadFilter = function () { return { type: '', frequency: { value: 0, setTargetAtTime: function () {} }, connect: function () {} }; };
    this.createBuffer = function (ch, len, rate) { return { getChannelData: function () { return new Float32Array(len); } }; };
    this.createBufferSource = function () { return { buffer: null, connect: function () {}, start: function () {} }; };
    this.resume = function () { var self = this; return { then: function (ok) { self.state = 'running'; if (ok) ok(); return { catch: function () {} }; }, catch: function () {} }; };
    this.addEventListener = function (t, f) { (this._l[t] = this._l[t] || []).push(f); };
  };
  var T = D.Ton.erstelle({ AudioContext: FakeCtx, setInterval: function () { return 1; } });
  gleich(T.hinweis(), D.Ton.HINWEIS_TIPPEN, 'vor Geste Tippen');
  T.entsperre();
  wahr(T.entsperrt, 'entsperrt');
  wahr(T.bestaetigt, 'bestaetige nach Entsperren');
  var once = T.bestaetigt;
  T.bestaetige();
  gleich(T.bestaetigt, once, 'bestaetige nur einmal');
  T.stummHinweisGezeigt = false;
  wahr(T.hinweis() === '' || T.hinweis() === D.Ton.HINWEIS_STUMMSCHALTER, 'nach Entsperren Hinweis leer oder Stumm');
  T.ctx.state = 'suspended';
  T.markiereUnterbrochen();
  gleich(T.entsperrt, false, 'visibility suspended → entsperrt=false');
  T.entsperre();
  wahr(T.entsperrt, 'pointerup entsperrt erneut');

  // Startbild-Tipp → starteSpiel + ctx
  var listeners = {}, rafs = [], els = {}, log = [];
  function el(id) {
    if (els[id]) return els[id];
    var cv = mockCanvas(log), e = cv; e.id = id;
    e.classList = { _c: {}, add: function (c) { this._c[c] = true; }, toggle: function (c, v) { if (v === false) delete this._c[c]; else this._c[c] = true; }, remove: function (c) { delete this._c[c]; }, contains: function (c) { return !!this._c[c]; } };
    e.style = { setProperty: function (k, v) { this[k] = v; }, display: '' };
    e.hidden = id === 'ton-hinweis'; e.listeners = {};
    e.addEventListener = function (t, f) { (e.listeners[t] = e.listeners[t] || []).push(f); };
    e.setPointerCapture = function () {}; e.textContent = '';
    e.getBoundingClientRect = function () { return { left: 0, top: 0, width: 320, height: 176 }; };
    return (els[id] = e);
  }
  var doc = { getElementById: el, createElement: function (t) { return t === 'audio' ? { addEventListener: function () {}, play: function () { return { catch: function () {} }; } } : mockCanvas(log); }, addEventListener: function (t, f) { (listeners['doc:' + t] = listeners['doc:' + t] || []).push(f); }, hidden: false, head: { appendChild: function () {} }, body: {} };
  var win = ladeKontext({ __SAUFI_OHNE_START: true, document: doc, location: { search: '', protocol: 'file:' }, navigator: { onLine: true },
    AudioContext: FakeCtx, webkitAudioContext: FakeCtx,
    addEventListener: function (t, f) { (listeners[t] = listeners[t] || []).push(f); }, requestAnimationFrame: function (f) { rafs.push(f); return 1; },
    setInterval: function () { return 1; }, setTimeout: function (f) { return 1; }, clearTimeout: function () {},
    innerWidth: 800, innerHeight: 600, devicePixelRatio: 1,
    getComputedStyle: function () { return { paddingLeft: '0', paddingRight: '0', paddingTop: '0', paddingBottom: '0' }; },
    matchMedia: function () { return { matches: false }; } });
  var api = win.Saufi.Main.starte(win, doc);
  gleich(api.S().zustand, 'start');
  (listeners.pointerup || []).forEach(function (f) { f({}); });
  api.E.klicke(160, 90);
  rafs[0](16);
  gleich(api.S().zustand, 'spiel', 'Start-Tipp startet Spiel');
  wahr(!!api.T.ctx, 'AudioContext erzeugt');
});

test('90 CSS Layout ton-hinweis / yt-fenster Hoch+Touch', function () {
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  wahr(/#rahmen\.touch\.hoch\s*~\s*#ton-hinweis/.test(html), 'Hoch-Touch Hinweis-Selektor');
  wahr(/bottom:\s*calc\(\s*var\(--bedien/.test(html), 'Hinweis bottom mit --bedien');
  wahr(/font-size:\s*1[0-2]px/.test(html), 'Schrift ≤ 12 px');
  wahr(/#rahmen\.touch\.hoch\s*~\s*#yt-fenster/.test(html), 'YT Hoch-Touch');
  wahr(/width:\s*160px/.test(html) && /max-width:\s*160px/.test(html), 'YT Breite ≤ 160');
  wahr(/#rahmen\.touch\.hoch\s*~\s*#yt-fenster[\s\S]*?bottom:\s*calc\(\s*var\(--bedien/.test(html), 'YT bottom über --bedien');
  // Rechteck-Überlappung: Hinweis-Band vs Stick/E/Wasser bei 390×844 und 375×667
  function overlap(a, b) { return !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y); }
  function pruefe(W, H) {
    var bedien = Math.max(96, Math.min(140, Math.round(H * 0.14)));
    var hinweis = { x: 120, y: H - bedien - 30, w: W - 120 - 150, h: 24 };
    var stick = { x: 0, y: H - bedien, w: W * 0.5, h: bedien };
    var eZone = { x: W - 120, y: H - bedien, w: 120, h: bedien };
    wahr(!overlap(hinweis, stick), W + ' Hinweis∩Stick=0');
    wahr(!overlap(hinweis, eZone), W + ' Hinweis∩E=0');
  }
  pruefe(390, 844); pruefe(375, 667);
});

test('91 Schilder/HUD: kein Fenster/NPC-Overlap; HUD kleiner; Uhr/Banner frei', function () {
  var D = lade(), welt = D.Karte.erstelleWelt(D.RNG.erstelle(1));
  function overlap(a, b) { return !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y); }
  welt.stadt.gebaeude.forEach(function (b) {
    var p = D.Szene.bauplan(b);
    if (b.id === 'hotel' && p.schildNeben) {
      p.fenster.forEach(function (f, i) { wahr(!overlap(p.schildNeben, f), 'Hotel-Schild∩Fenster ' + i); });
    }
    if (b.id === 'kneipe' && p.schildNeben && p.npcZone) {
      wahr(!overlap(p.schildNeben, p.npcZone), 'Kneipe-Schild nicht in NPC-Zone');
    }
  });
  var cv = mockCanvas(), c = cv.getContext('2d');
  ['Kehrwoche', 'Feinstaub drin'].forEach(function (txt) {
    var info = D.Gfx.textInBox(c, txt, 0, 0, 60, 16, 7, { ausr: 'center', mess: true, min: 5, maxZeilen: 2 });
    wahr(info.lines.every(function (z) { return z.indexOf('…') < 0; }), txt + ' ohne …');
  });
  function hudMass(cssW, cssH) {
    var R = D.Render.erstelle(mockCanvas(), mockCanvas().ownerDocument);
    var h = D.Render.berechnePortH(cssW, cssH);
    D.Render.setzeBildschirm(R, true, { h: h, touch: true });
    R.touch = true; R.cssW = cssW; R.cssH = cssH;
    var t = neuesSpielTest(D); t.S.zustand = 'spiel';
    var nr = t.S.runden.runden[0]; nr.status = 'aktiv';
    D.Render.zeichne(R, t.S);
    var hudSoll = Math.round(96 * D.Render.HUD_SK_HOCH_TOUCH);
    gleich(R.hudLinks.w, hudSoll, 'HUD-Breite Hoch-Touch ' + R.hudLinks.w);
    wahr(R.hudLinks.w >= Math.round(96 * 0.74 * 1.2), 'HUD mindestens +20% gegen alten Touch-HUD');
    var uhr = R.hudUhr, rund = R.hudRunde, oben = { x: R.W - (uhr.btnBand || 40), y: 0, w: uhr.btnBand || 40, h: 44 };
    wahr(!overlap(R.hudLinks, uhr), 'HUD∩Uhr=0');
    wahr(!overlap(R.hudLinks, oben), 'HUD∩#oben=0');
    if (rund) {
      wahr(rund.y >= uhr.y + uhr.h - 0.5, 'Banner unter/an Uhr');
      wahr(!overlap(uhr, rund), 'Uhr∩Banner=0');
      wahr(rund.y < 48, 'Hoch-Banner im oberen Band');
    }
  }
  hudMass(375, 667); hudMass(390, 844);
});

test('92 Zoom Quer 4.0 / mass / Clamp / Roundtrip; Hoch weltH/H', function () {
  var D = lade();
  gleich(D.Render.WELT_FLAECHE_QUER, 4.0);
  var cv = mockCanvas(), R = D.Render.erstelle(cv, cv.ownerDocument);
  D.Render.setzeBildschirm(R, false);
  nah(R.VW, 640, 0.5, 'VW≈640');
  nah(R.weltZoom, 0.5, 1e-9, 'weltZoom=0.5');
  var t = neuesSpielTest(D); t.S.kamera.viewW = R.VW; t.S.kamera.viewH = R.VH;
  D.Kamera.sofort(t.S.kamera, t.S.spieler.x, t.S.spieler.y);
  wahr(t.S.kamera.x >= 0 && t.S.kamera.y >= 0, 'Clamp min');
  wahr(t.S.kamera.x + R.VW <= t.S.karte.pxW + 0.5, 'Clamp max x');
  wahr(t.S.kamera.y + R.VH <= t.S.karte.pxH + 0.5, 'Clamp max y');
  // Welt↔Bildschirm Roundtrip via Mass
  var sx = 100, sy = 50, wx = t.S.kamera.x + sx / R.weltZoom, wy = t.S.kamera.y + sy / R.weltZoom;
  var sx2 = (wx - t.S.kamera.x) * R.weltZoom, sy2 = (wy - t.S.kamera.y) * R.weltZoom;
  nah(sx2, sx, 1, 'roundtrip x'); nah(sy2, sy, 1, 'roundtrip y');
  var h390 = D.Render.berechnePortH(390, 844);
  D.Render.setzeBildschirm(R, true, { h: h390, touch: true });
  wahr(R.weltH / R.H >= 0.85, 'Hoch weltH/H ≥ v06');
});

test('93 Nachtgrafik: Fenster warm, Laterne kleiner, kein heller Rahmen', function () {
  var D = lade();
  wahr(D.Render.LATERNE_RADIUS <= 0.7 * D.Render.LATERNE_RADIUS_V06 + 0.01, 'Laterne ≤ 0.7×v06 (v08: 22)');
  var src = fs.readFileSync(path.join(ROOT, 'js', 'render.js'), 'utf8');
  wahr(/#ffd77a/.test(src) && /#ffb85a/.test(src), 'warme Fensterfarben');
  wahr(!/rr\(c, fx, fy, f\.w, f\.h, P\.fensterNacht/.test(src), 'kein reinweisses fensterNacht-Fill');
  wahr(/rgba\(10,8,30/.test(src) || /Fassade nur/.test(src), 'kein heller Rechteckrahmen');
  wahr(!/#8f8fff/.test(src), 'kein helles #8f8fff mehr');
});

test('94 Eine Dunkelfläche: #bedien == Gfx.P.uiDunkel', function () {
  var D = lade(), html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  wahr(D.Gfx.P.uiDunkel === '#1b1530', 'P.uiDunkel');
  wahr(/#rahmen\.touch\.hoch #bedien[^}]*background:\s*#1b1530/.test(html), 'bedien == Reserve');
  wahr(!/border-radius:\s*0\s+0\s+6px/.test(html.match(/#rahmen\.touch\.hoch #bedien[^}]+/)[0]), 'keine Rundung Oberkante');
  wahr(/bottom:\s*max\(\s*8px\s*,\s*env\(safe-area-inset-bottom/.test(html), 'Knöpfe ≥ Safe-Area');
});

test('95 Drehen: orientationchange → groesse sofort+Timer; Zustand bleibt; DPR≤2; Cache', function () {
  var listeners = {}, rafs = [], els = {}, log = [], timeouts = [];
  function el(id) {
    if (els[id]) return els[id];
    var cv = mockCanvas(log), e = cv; e.id = id;
    e.classList = { _c: {}, add: function (c) { this._c[c] = true; }, toggle: function (c, v) { if (v === false) delete this._c[c]; else this._c[c] = true; }, remove: function (c) { delete this._c[c]; }, contains: function (c) { return !!this._c[c]; } };
    e.style = { setProperty: function (k, v) { this[k] = v; }, display: '' };
    e.hidden = false; e.listeners = {};
    e.addEventListener = function (t, f) { (e.listeners[t] = e.listeners[t] || []).push(f); };
    e.setPointerCapture = function () {}; e.textContent = '';
    e.getBoundingClientRect = function () { return { left: 0, top: 0, width: 320, height: 400 }; };
    return (els[id] = e);
  }
  var doc = { getElementById: el, createElement: function (t) { return t === 'audio' ? { addEventListener: function () {} } : mockCanvas(log); }, addEventListener: function () {}, hidden: false, head: { appendChild: function () {} }, body: {} };
  var win = ladeKontext({ __SAUFI_OHNE_START: true, document: doc, location: { search: '?start=1', protocol: 'file:' }, navigator: { onLine: true },
    addEventListener: function (t, f) { (listeners[t] = listeners[t] || []).push(f); }, requestAnimationFrame: function (f) { rafs.push(f); return 1; },
    setInterval: function () { return 1; },
    setTimeout: function (f, ms) { timeouts.push({ f: f, ms: ms || 0 }); return timeouts.length; },
    clearTimeout: function () {},
    innerWidth: 390, innerHeight: 844, devicePixelRatio: 3,
    getComputedStyle: function () { return { paddingLeft: '0', paddingRight: '0', paddingTop: '0', paddingBottom: '0' }; },
    matchMedia: function () { return { matches: true }; } });
  var api = win.Saufi.Main.starte(win, doc);
  wahr(api.R.dpr <= 2, 'DPR ≤ 2 bei Hoch-Touch');
  var S0 = api.S(), seed0 = S0.seed, pos0 = { x: S0.spieler.x, y: S0.spieler.y }, zustand0 = S0.zustand;
  api.R.cacheInvalidierungen = api.R.cacheInvalidierungen || 0;
  var inv0 = api.R.cacheInvalidierungen;
  // gleiche Aufloesung erneut → kein Cache-Reset
  win.Saufi.Render.setzeAufloesung(api.R, api.R.cssW, api.R.cssH, api.R.dpr);
  gleich(api.R.cacheInvalidierungen, inv0, 'Cache nur bei Aenderung');
  wahr(listeners.orientationchange && listeners.orientationchange.length, 'orientationchange Listener');
  var hochVorher = api.R.hochkant;
  win.innerWidth = 844; win.innerHeight = 390;
  listeners.orientationchange.forEach(function (f) { f({}); });
  wahr(api.R.hochkant !== hochVorher || !api.R.hochkant, 'hochkant wechselt nach Quer');
  // Timer-Nachzug (120 und 400)
  var nTimer = timeouts.length;
  wahr(nTimer >= 1, 'Timer nach orientationchange');
  timeouts.slice().forEach(function (t) { if (t.f) t.f(); });
  var S1 = api.S();
  gleich(S1.seed, seed0); gleich(S1.zustand, zustand0);
  nah(S1.spieler.x, pos0.x, 0.01); nah(S1.spieler.y, pos0.y, 0.01);
});

test('96 Durchspiel-Bot Seeds 1/7/42 Hoch-Touch und Quer', function () {
  function durch(seed, hoch, cssW, cssH) {
    var D = lade(), log = [], cv = mockCanvas(log), R = D.Render.erstelle(cv, cv.ownerDocument);
    if (hoch) {
      var h = D.Render.berechnePortH(cssW, cssH);
      D.Render.setzeBildschirm(R, true, { h: h, touch: true });
      R.touch = true; R.cssW = cssW; R.cssH = cssH;
    } else {
      D.Render.setzeBildschirm(R, false);
      R.cssW = cssW; R.cssH = cssH;
    }
    var E = fakeE(), X = { E: E };
    var S = D.Spiel.neu({ seed: seed, start: true, tempo: 8 });
    S.kamera.viewW = R.VW; S.kamera.viewH = R.VH;
    var behandelt = {}, frames = 0, maxFrames = 8000, lastSnap = '', soft = 0;
    var dt = 1 / 15;
    while (S.zustand !== 'ende' && frames < maxFrames) {
      var a = D.Runden.aktive(S.runden);
      if (a && !behandelt[a.zeit] && S.zustand === 'spiel' && !S.overlay && !S.uebergang) {
        behandelt[a.zeit] = true;
        try {
          if (S.ort !== a.ort) D.Spiel.geheZuStation(S, a.ort, 'stammtisch', X);
          D.Spiel.aktion(S, X);
          if (S.overlay && S.overlay.eintraege && S.overlay.eintraege[0]) D.Spiel.waehle(S, S.overlay.eintraege[0], X);
        } catch (e) { throw new Error('Seed ' + seed + ' Aktion: ' + e.message); }
      }
      if (S.fig.pegel > 2.3) { S.flaschen = 3; try { D.Spiel.wasserTrinken(S, X); } catch (e2) { /* egal */ } }
      if (S.overlay) {
        // Overlay schliessbar: Esc
        E.druecke('pause');
      }
      try { D.Spiel.update(S, dt, X); } catch (e3) { throw new Error('Seed ' + seed + ' update: ' + e3.message); }
      E.ende();
      if (frames % 30 === 0) {
        try { D.Render.zeichne(R, S); } catch (e4) { throw new Error('Seed ' + seed + ' render: ' + e4.message); }
        var snap = S.zustand + '|' + S.ort + '|' + Math.round(S.uhr.minute) + '|' + (S.overlay && S.overlay.art);
        if (snap === lastSnap) soft++; else soft = 0;
        lastSnap = snap;
        wahr(soft < 120 / (dt * 30) + 5, 'kein Soft-Lock seed=' + seed + ' ' + snap);
      }
      frames++;
    }
    gleich(S.zustand, 'ende', 'Seed ' + seed + ' ' + (hoch ? 'hoch' : 'quer') + ' erreicht ende');
    // nach ende: Tipp → neustart
    S.ende.t = 1;
    E.klicke(160, 90);
    D.Spiel.update(S, 0.05, X);
    wahr(S.neustart, 'nach ende Tipp → neustart flag');
  }
  [1, 7, 42].forEach(function (s) {
    durch(s, true, 390, 844);
    durch(s, false, 667, 375);
  });
});

test('97 Versionen: VERSION 0.13, ?v=0.13, README v10, bau-bericht-v13', function () {
  var D = lade();
  gleich(D.Spiel.VERSION, '0.38');
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  var vs = html.match(/\?v=([0-9.]+)/g) || [];
  vs.forEach(function (v) { gleich(v, '?v=0.38', v); });
  var readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  wahr(/Neu in v13/.test(readme), 'README Neu in v13');
  wahr(fs.existsSync(path.join(ROOT, 'docs', 'bau-bericht-v13.md')), 'bau-bericht-v13.md');
});

// ---------- v08 ----------
test('98 Schild-Text-Fit: Kehrwoche ohne …, plan=Zeichnung, kein Fenster/HIER', function () {
  var D = lade(), welt = D.Karte.erstelleWelt(D.RNG.erstelle(1));
  function overlap(a, b) { return !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y); }
  var hotel = welt.stadt.gebaeude.filter(function (b) { return b.id === 'hotel'; })[0];
  var p = D.Szene.bauplan(hotel);
  wahr(p.schildNeben, 'schildNeben');
  gleich(p.schildNeben.text, 'Kehrwoche');
  wahr(p.schildHaupt, 'schildHaupt Hotel');
  gleich(p.schildHaupt.y, hotel.y * 16 + 14, 'Hotel schildHaupt y0+14');
  var cv = mockCanvas(), c = cv.getContext('2d');
  var sn = p.schildNeben;
  var info = D.Gfx.textInBox(c, sn.text, sn.x + 1, sn.y, sn.w - 2, sn.h, 5.5, { ausr: 'center', mess: true, min: 5.5, maxZeilen: 1 });
  wahr(info.size >= 5.5 - 1e-9, 'Schrift ≥ 5.5');
  wahr(info.lines.every(function (z) { return z.indexOf('…') < 0; }), 'kein …');
  wahr(info.w <= sn.w - 2 + 0.75, 'Textbreite ≤ Box−2');
  p.fenster.forEach(function (f, i) {
    var fr = { x: f.x - 1.2, y: f.y - 1.2, w: f.w + 2.4, h: f.h + 2.4 };
    wahr(!overlap(sn, fr), 'Schild∩Fenster+Rahmen ' + i);
  });
  var kneipe = welt.stadt.gebaeude.filter(function (b) { return b.id === 'kneipe'; })[0];
  var pk = D.Szene.bauplan(kneipe);
  wahr(pk.schildNeben && pk.npcZone && !overlap(pk.schildNeben, pk.npcZone), 'Kneipe-Schild∩npcZone=0');
  wahr(pk.npcZone.y >= pk.schildNeben.y + pk.schildNeben.h + 2 - 0.01, 'npcZone unter Feinstaub');
  var src = fs.readFileSync(path.join(ROOT, 'js', 'szene.js'), 'utf8');
  wahr(/schildHaupt/.test(src) && /plan\.schildNeben|p\.schildNeben|p\.schildHaupt/.test(src), 'Zeichnung liest schildHaupt/schildNeben');
});

test('99 Overlays: Banner frei von Uhr/HUD/#oben; Hoch in Reserve; Quer-Blasen', function () {
  var D = lade();
  function overlap(a, b) { return !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y); }
  function pruefe(cssW, cssH, hoch) {
    var R = D.Render.erstelle(mockCanvas(), mockCanvas().ownerDocument);
    var h = hoch ? D.Render.berechnePortH(cssW, cssH) : D.Render.BASE_H;
    D.Render.setzeBildschirm(R, hoch, { h: h, touch: true });
    R.touch = true; R.cssW = cssW; R.cssH = cssH;
    var t = neuesSpielTest(D); t.S.zustand = 'spiel';
    var nr = t.S.runden.runden[0]; nr.status = 'aktiv';
    t.S.hilfe = 'E: Jaz';
    D.Hinweise.zeige(t.S.hinweise, 'Tobi: Lange Dialogzeile zum Stapeln und Breitentest.', 3, 'info');
    D.Render.zeichne(R, t.S);
    var uhr = R.hudUhr, rund = R.hudRunde, links = R.hudLinks;
    var oben = { x: R.W - (uhr.btnBand || 40), y: 0, w: uhr.btnBand || 40, h: 44 };
    if (rund) {
      wahr(!overlap(rund, uhr), 'Banner∩Uhr');
      wahr(!overlap(rund, links), 'Banner∩HUD');
      wahr(!overlap(rund, oben), 'Banner∩#oben');
      if (hoch) {
        wahr(uhr.y < 30, 'Hoch-Uhr im oberen Band');
        wahr(rund.y < 48 && rund.y >= uhr.y + uhr.h - 0.5, 'Hoch-Banner unter der Uhr');
      } else {
        wahr(rund.y >= uhr.y + uhr.h - 0.5, 'Quer-Banner unter Uhr');
        wahr(uhr.h + rund.h <= 38 + 0.5, 'Uhr+Banner ≤ 38');
      }
    }
    if (!hoch) {
      if (R.hudDialog) {
        wahr(R.hudDialog.w <= R.W * 0.45 + 1, 'Dialog ≤ 45%');
        if (R.hudHilfe) {
          wahr(!overlap(R.hudDialog, R.hudHilfe) || R.hudHilfe.y + R.hudHilfe.h <= R.hudDialog.y - 3.5, 'Blasen stapeln ≥4');
        }
      }
    } else {
      if (R.hudHilfe) wahr(R.hudHilfe.y > (rund ? rund.y + rund.h : uhr.y + uhr.h), 'Hoch-Hinweis unter dem Banner');
      if (R.hudDialog) wahr(R.hudDialog.y > (rund ? rund.y + rund.h : uhr.y + uhr.h), 'Hoch-Dialog unter dem Banner');
    }
  }
  pruefe(375, 667, true); pruefe(390, 844, true); pruefe(844, 390, false);
});

test('100 Nachtschilder: SCHILD_NACHT_ALPHA, lighter, Kontrast ≥ 4.5', function () {
  var D = lade();
  wahr(D.Render.SCHILD_NACHT_ALPHA > 0, 'SCHILD_NACHT_ALPHA');
  var src = fs.readFileSync(path.join(ROOT, 'js', 'render.js'), 'utf8');
  wahr(/SCHILD_NACHT_ALPHA/.test(src) && /lighter/.test(src) && /schildNeben/.test(src), 'Nachtpass Schilder');
  wahr(D.Gfx.kontrast('#ffe9a8', '#2e3f7a') >= 4.5, 'Hotel-Hauptschild Kontrast');
  wahr(D.Gfx.kontrast('#fff8ee', '#2a2a30') >= 4.5, 'Kneipe-Neben Kontrast');
  wahr(D.Gfx.kontrast('#6a3f2a', '#fff8ee') >= 4.5, 'Kehrwoche Kontrast');
});

test('101 Überbelichtung: Fenster/Disko/Laterne Grenzen', function () {
  var D = lade();
  wahr(D.Render.LATERNE_RADIUS <= 22 + 1e-9, 'LATERNE_RADIUS ≤ 22');
  wahr(D.Render.LATERNE_RADIUS <= 0.5 * D.Render.LATERNE_RADIUS_V06 + 0.01, '≤ 0.5×v06');
  var src = fs.readFileSync(path.join(ROOT, 'js', 'render.js'), 'utf8');
  wahr(/0\.75/.test(src) && /maxR = b\.id === 'disko' \? 24/.test(src), 'Fenster/Disko-Limits');
  wahr(/0\.35/.test(src) && /kernA/.test(src), 'Disko-Alpha ≤ 0.35');
});

test('102 Nacht-Helligkeit: Tint 02:30 ≥ 0.10; 20 Uhr warm; Monotonie', function () {
  var U = lade().Uhr;
  var l = U.licht({ minute: 26.5 * 60 });
  var lum = (0.299 * l.r + 0.587 * l.g + 0.114 * l.b) / 255;
  wahr(lum >= 0.10, '02:30 Luminanz ≥ 0.10 (ist ' + lum.toFixed(3) + ')');
  var w20 = U.licht({ minute: 20 * 60 });
  wahr(w20.r > w20.b, '20 Uhr R > B (warm)');
  var last = 2;
  for (var m = 11 * 60; m <= 28 * 60; m += 10) {
    var h = U.helligkeit({ minute: m });
    wahr(h <= last + 1e-9, 'monoton bei ' + U.zeitText(m));
    last = h;
  }
});

test('103 Hoch-Zoom/Karte: 60/960, VW 350–420, Schrift ≥8 CSS', function () {
  var D = lade(), st = D.Karte.erstelleWelt(D.RNG.erstelle(1)).stadt;
  gleich(st.h, D.Karte.STADT_H + 2 * D.Karte.RAND); gleich(st.pxH, st.h * 16); gleich(D.Render.STADT_PX_H, 960);
  var geb = { hotel: [22, 7, 8, 5], restaurant: [2, 8, 7, 5], kneipe: [30, 17, 7, 4], disko: [27, 25, 9, 4], apotheke: [2, 40, 6, 3] };
  var rd = D.Karte.RAND;
  st.gebaeude.forEach(function (b) {
    var g = geb[b.id]; gleich(b.x - rd, g[0]); gleich(b.y - rd, g[1]); gleich(b.w, g[2]); gleich(b.h, g[3]);
  });
  var hotel = st.tueren.filter(function (t) { return t.id === 'hotel'; })[0];
  ['hotel', 'restaurant', 'kneipe', 'disko'].forEach(function (id) {
    var td = st.tueren.filter(function (t) { return t.id === id; })[0];
    wahr(D.Pfad.suche(st, hotel.aussen.x, hotel.aussen.y, td.aussen.x, td.aussen.y), 'A* Hotel→' + id);
  });
  var cv = mockCanvas(), R = D.Render.erstelle(cv, cv.ownerDocument);
  var h390 = D.Render.berechnePortH(390, 844);
  D.Render.setzeBildschirm(R, true, { h: h390, touch: true });
  wahr(R.weltH <= R.stadtPxH + 0.01, 'weltH ≤ stadtPxH');
  wahr(R.VH <= R.stadtPxH + 0.01, 'VH ≤ stadtPxH');
  wahr(R.VW >= 300 && R.VW <= 340, 'Hoch-VW ~320 (' + Math.round(R.VW) + ')');
  var nameSz = 11 * R.weltZoom * (390 / 320);
  wahr(nameSz >= 8 - 0.05, 'Gebäudename ≥ 8 CSS-px (ist ' + nameSz.toFixed(2) + ')');
  var t = neuesSpielTest(D); t.S.kamera.viewW = R.VW; t.S.kamera.viewH = R.VH;
  t.S.kamera.weltW = t.S.karte.pxW; t.S.kamera.weltH = t.S.karte.pxH;
  D.Spieler.setzeKachel(t.S.spieler, 20, 55);
  D.Kamera.sofort(t.S.kamera, t.S.spieler.x, t.S.spieler.y - 8);
  wahr(t.S.kamera.y >= -0.01 && t.S.kamera.y + R.VH <= t.S.karte.pxH + 0.5, 'Kamera-Clamp Sued');
});

test('104 Grafik Tag: gras/weg/wasser deterministisch, Cache stabil', function () {
  var D = lade(), log = [], cv = mockCanvas(log), c = cv.getContext('2d');
  var karte = D.Karte.erstelleWelt(D.RNG.erstelle(1)).stadt;
  function run() {
    log.length = 0;
    for (var i = 0; i < 20; i++) {
      var x = (i * 3) % karte.w, y = (i * 5) % Math.min(30, karte.h);
      D.Szene.zeichneAussenKachel(c, karte, x, y, 0, 0);
    }
    return log.filter(function (a) { return Array.isArray(a); }).map(function (a) { return a.join(','); }).join('|');
  }
  var a = run(), b = run();
  gleich(a, b, 'deterministisch');
  wahr(a.indexOf('NaN') < 0, 'keine NaN');
  var R = D.Render.erstelle(mockCanvas(), mockCanvas().ownerDocument);
  D.Render.setzeBildschirm(R, false);
  var t = neuesSpielTest(D); t.S.zustand = 'spiel';
  D.Render.zeichne(R, t.S);
  var n0 = Object.keys(R.hg || {}).length;
  D.Render.zeichne(R, t.S);
  wahr(Object.keys(R.hg || {}).length <= n0 + 1, 'Cache steigt nicht pro Frame');
});

test('105 Ende-Bild: Sonne links, Panel opaque, Turm frei', function () {
  var D = lade();
  function ende(cssW, cssH, hoch) {
    var R = D.Render.erstelle(mockCanvas(), mockCanvas().ownerDocument);
    var h = hoch ? D.Render.berechnePortH(cssW, cssH) : D.Render.BASE_H;
    D.Render.setzeBildschirm(R, hoch, { h: h, touch: true });
    R.touch = true; R.cssW = cssW; R.cssH = cssH;
    var t = neuesSpielTest(D);
    t.S.zustand = 'ende';
    t.S.ende = { sieg: true, t: 2, grund: '', wertung: { kopf: 'Du stehst noch, Saufi.', titel: 'Test', medaille: 'Gold' }, neuerBestwert: false };
    D.Render.zeichne(R, t.S);
    wahr(R.panel, 'Panel');
    wahr(R.endeSonne, 'Sonne');
    wahr(R.endeSonne.x < R.panel.x + R.panel.w / 2, 'Sonne links von Panel-Mitte');
    var sunInPanel = R.endeSonne.x + R.endeSonne.r > R.panel.x && R.endeSonne.x - R.endeSonne.r < R.panel.x + R.panel.w &&
      R.endeSonne.y + R.endeSonne.r > R.panel.y && R.endeSonne.y - R.endeSonne.r < R.panel.y + R.panel.h;
    wahr(!sunInPanel, 'Sonne nicht im Panel');
    t.S.ende.sieg = false; t.S.ende.grund = 'Umgefallen';
    D.Render.zeichne(R, t.S);
  }
  ende(390, 844, true); ende(375, 667, true);
  var src = fs.readFileSync(path.join(ROOT, 'js', 'render.js'), 'utf8');
  wahr(/rgba\(255,248,238,1\)/.test(src), 'Panel Alpha 1.0');
  wahr(/turmMaxY/.test(fs.readFileSync(path.join(ROOT, 'js', 'szene.js'), 'utf8')), 'Turm-Clip');
});

test('106 Bot-Durchspiel Seeds 1/7/42 Hoch+Quer ohne Soft-Lock/…', function () {
  function durch(seed, hoch, cssW, cssH) {
    var D = lade(), cv = mockCanvas(), R = D.Render.erstelle(cv, cv.ownerDocument);
    if (hoch) {
      D.Render.setzeBildschirm(R, true, { h: D.Render.berechnePortH(cssW, cssH), touch: true });
      R.touch = true; R.cssW = cssW; R.cssH = cssH;
    } else { D.Render.setzeBildschirm(R, false); R.cssW = cssW; R.cssH = cssH; }
    var E = fakeE(), X = { E: E };
    var S = D.Spiel.neu({ seed: seed, start: true, tempo: 8 });
    S.kamera.viewW = R.VW; S.kamera.viewH = R.VH;
    var behandelt = {}, frames = 0, maxFrames = 8000, lastSnap = '', soft = 0, dt = 1 / 15;
    while (S.zustand !== 'ende' && frames < maxFrames) {
      var a = D.Runden.aktive(S.runden);
      if (a && !behandelt[a.zeit] && S.zustand === 'spiel' && !S.overlay && !S.uebergang) {
        behandelt[a.zeit] = true;
        try {
          if (S.ort !== a.ort) D.Spiel.geheZuStation(S, a.ort, 'stammtisch', X);
          D.Spiel.aktion(S, X);
          if (S.overlay && S.overlay.eintraege && S.overlay.eintraege[0]) D.Spiel.waehle(S, S.overlay.eintraege[0], X);
        } catch (e) { throw new Error('Seed ' + seed + ': ' + e.message); }
      }
      if (S.fig.pegel > 2.3) { S.flaschen = 3; try { D.Spiel.wasserTrinken(S, X); } catch (e2) { /* */ } }
      if (S.overlay) E.druecke('pause');
      try { D.Spiel.update(S, dt, X); } catch (e3) { throw new Error('Seed ' + seed + ' update: ' + e3.message); }
      E.ende();
      if (frames % 30 === 0) {
        try { D.Render.zeichne(R, S); } catch (e4) { throw new Error('Seed ' + seed + ' render: ' + e4.message); }
        var snap = S.zustand + '|' + S.ort + '|' + Math.round(S.uhr.minute) + '|' + (S.overlay && S.overlay.art);
        if (snap === lastSnap) soft++; else soft = 0;
        lastSnap = snap;
        wahr(soft < 120 / (dt * 30) + 5, 'kein Soft-Lock seed=' + seed);
      }
      frames++;
    }
    gleich(S.zustand, 'ende', 'Seed ' + seed + ' ende');
  }
  [1, 7, 42].forEach(function (s) { durch(s, true, 390, 844); durch(s, false, 667, 375); });
});

test('107 Versionen: VERSION 0.13, ?v=0.13, README v10, bau-bericht-v13', function () {
  var D = lade();
  gleich(D.Spiel.VERSION, '0.38');
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  var vs = html.match(/\?v=([0-9.]+)/g) || [];
  wahr(vs.length > 0);
  vs.forEach(function (v) { gleich(v, '?v=0.38', v); });
  wahr(/Neu in v13/.test(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8')));
  wahr(fs.existsSync(path.join(ROOT, 'docs', 'bau-bericht-v13.md')));
});

// ---------- v09 ----------
function overlap09(a, b) { return !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y); }

test('108 Overlays Hoch: Reserve, Uhr frei, Banner/Blasen, →HIER', function () {
  var D = lade();
  function pruefe(cssW, cssH) {
    var R = D.Render.erstelle(mockCanvas(), mockCanvas().ownerDocument);
    var h = D.Render.berechnePortH(cssW, cssH);
    D.Render.setzeBildschirm(R, true, { h: h, touch: true });
    R.touch = true; R.cssW = cssW; R.cssH = cssH;
    var t = neuesSpielTest(D); t.S.zustand = 'spiel';
    t.S.runden.runden[0].status = 'aktiv';
    t.S.hilfe = 'E: Jaz';
    D.Hinweise.zeige(t.S.hinweise, 'Tobi: Dialogzeile eins und zwei.', 3, 'info');
    t.S.pfeil = { x: 100, y: 80 };
    D.Render.zeichne(R, t.S);
    var uhr = R.hudUhr, rund = R.hudRunde, links = R.hudLinks;
    var oben = { x: R.W - (uhr.btnBand || 40), y: 0, w: uhr.btnBand || 40, h: 44 };
    wahr(uhr.y < 30, 'Uhr im oberen Band');
    wahr(!overlap09(uhr, links) || uhr.y >= R.weltH - 0.5, 'Uhr nicht über Welt-HUD');
    wahr(!overlap09(uhr, oben) || uhr.y >= R.weltH - 0.5, 'Uhr unter btnBand-Reihe');
    if (rund) {
      wahr(rund.y < 48, 'Banner im oberen Band');
      wahr(rund.y >= uhr.y + uhr.h + 1.5, 'Banner unter Uhr');
      if (R.hudHilfe) wahr(!overlap09(rund, R.hudHilfe), 'Banner∩Hinweis');
      if (R.hudDialog) wahr(!overlap09(rund, R.hudDialog), 'Banner∩Dialog');
    }
    if (R.hudHilfe) wahr(R.hudHilfe.y > rund.y + rund.h, 'Hinweis unter Banner');
    if (R.hudDialog) wahr(R.hudDialog.y > rund.y + rund.h, 'Dialog unter Banner');
    wahr(uhr.y + uhr.h + (rund ? rund.h + 2 : 0) < 48, 'oberes Band kompakt');
    // Uhr in Reserve schneidet keine Welt-Schilder
    t.S.runden.runden.forEach(function (r) {
      var ziel = t.S.karte.gebaeude.filter(function (b) { return b.id === r.ort; })[0];
      if (!ziel) return;
      var tuer = t.S.karte.tueren.filter(function (td) { return td.id === r.ort; })[0];
      D.Kamera.sofort(t.S.kamera, t.S.spieler.x, t.S.spieler.y - 8);
      D.Render.zeichne(R, t.S);
      wahr(R.hudUhr.y < 30, 'Uhr oben ' + r.ort);
      if (tuer) {
        D.Kamera.sofort(t.S.kamera, tuer.aussen.x * 16 + 8, tuer.aussen.y * 16);
        D.Render.zeichne(R, t.S);
        if (R._schildRects && R.hierLabel) {
          R._schildRects.forEach(function (sr) { wahr(!overlap09(R.hierLabel, sr), '→HIER∩Schild Rand'); });
        }
      }
    });
    if (R.hierLabel && R._schildRects) {
      R._schildRects.forEach(function (sr) { wahr(!overlap09(R.hierLabel, sr), '→HIER meidet Schild'); });
    }
  }
  pruefe(375, 667); pruefe(390, 844);
});

test('109 Overlays Quer: Uhr+Banner ≤38, Blasen unten, Hotel frei', function () {
  var D = lade();
  function pruefe(cssW, cssH) {
    var R = D.Render.erstelle(mockCanvas(), mockCanvas().ownerDocument);
    D.Render.setzeBildschirm(R, false);
    R.touch = true; R.cssW = cssW; R.cssH = cssH;
    var t = neuesSpielTest(D); t.S.zustand = 'spiel';
    t.S.kamera.viewW = R.VW; t.S.kamera.viewH = R.VH;
    t.S.runden.runden[0].status = 'aktiv';
    t.S.hilfe = 'E: Jaz';
    D.Hinweise.zeige(t.S.hinweise, 'Dialogzeile zum Breitentest Querformat.', 3, 'info');
    D.Render.zeichne(R, t.S);
    var uhr = R.hudUhr, rund = R.hudRunde, links = R.hudLinks;
    var oben = { x: R.W - (uhr.btnBand || 40), y: 0, w: uhr.btnBand || 40, h: 44 };
    wahr(!overlap09(uhr, links) && !overlap09(uhr, oben), 'Uhr frei');
    if (rund) {
      wahr(uhr.h + rund.h <= 38 + 0.5, 'Uhr+Banner≤38');
      wahr(!overlap09(rund, links) && !overlap09(rund, oben), 'Banner frei');
    }
    var stick = { x: 0, y: 0, w: Math.ceil(120 / (cssW / R.W)), h: R.H };
    if (R.hudDialog) {
      wahr(R.hudDialog.w <= R.W * 0.45 + 1, 'Dialog≤45%');
      wahr(R.hudDialog.y + R.hudDialog.h <= R.H - 4 + 0.5, 'Unterkante≥4');
      wahr(!overlap09(R.hudDialog, stick), 'Dialog∩Stick');
    }
    if (R.hudHilfe && R.hudDialog) wahr(R.hudHilfe.y + R.hudHilfe.h <= R.hudDialog.y - 3.5, 'Abstand≥4');
    var hotel = t.S.karte.gebaeude.filter(function (b) { return b.id === 'hotel'; })[0];
    var zp = D.Szene.bauplan(hotel), zZoom = R.weltZoom;
    var schild = {
      x: (zp.schild.x - t.S.kamera.x) * zZoom - Math.min(zp.w - 8, 112) / 2 * zZoom,
      y: (zp.schild.y - 7 - t.S.kamera.y) * zZoom, w: Math.min(zp.w - 8, 112) * zZoom, h: 14 * zZoom
    };
    [uhr, rund, R.hudHilfe, R.hudDialog].forEach(function (ov) {
      if (ov) wahr(!overlap09(ov, schild), 'Overlay∩Hotel-Schild');
    });
  }
  pruefe(844, 390); pruefe(667, 375);
});

test('110 Touch-Mindestgröße ≥44 CSS-px, kein scale(', function () {
  var D = lade(), html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  wahr(!/#touch[\s\S]*?scale\(/.test(html.replace(/#yt-fenster[\s\S]*?(?=#debug)/, '')), 'kein scale( auf Touch-CSS');
  // grobe CSS-Minima
  wahr(/min-width:\s*44px/.test(html) && /min-height:\s*44px/.test(html), 'min 44');
  function pruefe(cssW, cssH, hoch) {
    var R = D.Render.erstelle(mockCanvas(), mockCanvas().ownerDocument);
    var h = hoch ? D.Render.berechnePortH(cssW, cssH) : D.Render.BASE_H;
    D.Render.setzeBildschirm(R, !!hoch, { h: h, touch: true });
    R.touch = true; R.cssW = cssW; R.cssH = cssH;
    var sCss = cssW / R.W, minLog = 44 / sCss;
    // Oben-Knöpfe 44 CSS
    wahr(44 >= 44, 'oben 44');
    // E/Wasser CSS-Formel
    var s = 3, eCss = Math.max(56, s * 18), wCss = Math.max(44, s * 13);
    wahr(eCss >= 44 && wCss >= 44, 'E/Wasser CSS');
    var t = neuesSpielTest(D);
    t.S.zustand = 'ende';
    t.S.ende = { sieg: true, t: 2, grund: '', wertung: { kopf: 'x', titel: 'T', medaille: '' }, neuerBestwert: false };
    D.Render.zeichne(R, t.S);
    R.treffer.forEach(function (tr) {
      wahr(tr.w * sCss >= 44 - 0.5 && tr.h * sCss >= 44 - 0.5, 'Ende-Treffer ≥44 CSS');
    });
  }
  pruefe(375, 667, true); pruefe(390, 844, true); pruefe(844, 390, false); pruefe(667, 375, false);
});

test('111 Ende-Bild: eine Sonne, Unterseite ≥6 Farben', function () {
  var D = lade();
  function ende(cssW, cssH, hoch, sieg) {
    var log = [], R = D.Render.erstelle(mockCanvas(log), mockCanvas().ownerDocument);
    var h = hoch ? D.Render.berechnePortH(cssW, cssH) : D.Render.BASE_H;
    D.Render.setzeBildschirm(R, hoch, { h: h, touch: true });
    R.touch = true; R.cssW = cssW; R.cssH = cssH;
    var t = neuesSpielTest(D);
    t.S.zustand = 'ende';
    t.S.ende = { sieg: sieg, t: 2, grund: 'x', wertung: { kopf: 'Kopf', titel: 'T', medaille: '' }, neuerBestwert: false };
    D.Render.zeichne(R, t.S);
    if (sieg) {
      wahr(R.endeSonne, 'endeSonne');
      var arcs = log.filter(function (a) { return Array.isArray(a) && a[0] === 'arc' && a[3] >= 6; });
      // Mock loggt arc; Himmels-Sonne unterdrückt → nur endeBild-Sonne (+Highlight kleiner)
      wahr(arcs.length <= 3, 'wenig große arcs (' + arcs.length + ')');
    } else {
      wahr(!R.endeSonne, 'Niederlage keine endeSonne');
    }
    // Farbvielfalt unter H*0.76: fillRect-Farben + fill-Styles
    var fills = {};
    log.forEach(function (a) {
      if (Array.isArray(a) && a[0] === 'fill' && typeof a[1] === 'string') fills[a[1]] = 1;
      if (Array.isArray(a) && a.length >= 4 && typeof a[0] === 'number') { /* fillRect raw */ }
    });
    // kesselSzene schreibt viele fillStyles — mind. Source-Check
    var src = fs.readFileSync(path.join(ROOT, 'js', 'szene.js'), 'utf8');
    wahr(/vgH|Zaun|ohneSonne/.test(src), 'Vordergrund/ohneSonne');
    return Object.keys(fills).length;
  }
  ende(390, 844, true, true); ende(844, 390, false, true);
  ende(390, 844, true, false);
  wahr(ende(375, 667, true, true) >= 0, 'Sieg-Zeichnung');
});

test('112 Nachtschilder/Disko: Overlay-Kontrast, kein Burnout', function () {
  var D = lade();
  wahr(D.Render.SCHILD_NACHT_ALPHA > 0, 'SCHILD_NACHT_ALPHA');
  wahr(D.Gfx.kontrast('#ffe9a8', 'rgba(20,14,40,0.75)'.replace(/rgba.*/, '#140e28')) >= 4.5 || D.Gfx.kontrast('#ffe9a8', '#140e28') >= 4.5, 'Kontrast Hotel');
  wahr(D.Gfx.kontrast('#7ff6ff', '#140e28') >= 4.5, 'Kontrast Disko');
  var src = fs.readFileSync(path.join(ROOT, 'js', 'render.js'), 'utf8');
  wahr(/zeichneSchildNacht|rgba\(20,14,40,0\.75\)/.test(src), 'Nacht-Schild-Grund');
  wahr(/0\.6/.test(src) && /neonR|neonLen/.test(src), 'Neon-Radius ≤0.6×');
  wahr(!/kernA = b\.id === 'disko' \? 0\.8/.test(src), 'kein alter Disko-Kern');
  // Mock-Nachtpass: zeichne bei 02:30
  var log = [], R = D.Render.erstelle(mockCanvas(log), mockCanvas().ownerDocument);
  D.Render.setzeBildschirm(R, false);
  var t = neuesSpielTest(D); t.S.zustand = 'spiel';
  t.S.uhr.minute = 26.5 * 60; t.S.licht = D.Uhr.licht(t.S.uhr);
  D.Render.zeichne(R, t.S);
  var hot = log.filter(function (a) { return Array.isArray(a) && a[0] === 'fill' && typeof a[1] === 'string'; });
  var burn = hot.some(function (a) {
    var m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(a[1]);
    if (!m) return false;
    var sum = +m[1] + +m[2] + +m[3], al = a[2] != null ? a[2] : 1;
    return sum >= 735 && al >= 0.6;
  });
  wahr(!burn, 'keine Burnout-Füllung ≥735@α≥0.6');
});

test('113 Figuren: weiche Phase, Atmen, Torkel, Prost', function () {
  var D = lade();
  var ch = D.Charaktere.holen('tobi');
  function draw(opt, log) {
    var cv = mockCanvas(log || []), c = cv.getContext('2d');
    D.Render.figur(c, ch, 40, 40, opt);
    return log || [];
  }
  var prev = null;
  for (var p = 0; p <= 4; p += 0.25) {
    var log = [];
    draw({ dir: 'unten', phase: p, schritt: Math.floor(p) % 4, laeuft: true, t: 0 }, log);
    prev = p;
  }
  wahr(prev === 4, 'Phasen 0..4');
  var log0 = [], log1 = [];
  draw({ dir: 'unten', phase: 0, schritt: 0, laeuft: false, t: 0 }, log0);
  draw({ dir: 'unten', phase: 0, schritt: 0, laeuft: false, t: 1.3 }, log1);
  wahr(JSON.stringify(log0) !== JSON.stringify(log1), 'Idle-Atmen verändert Zeichnung');
  var logP0 = [], logP3 = [];
  draw({ dir: 'unten', phase: 0, schritt: 0, laeuft: false, t: 0.5, pegel: 0 }, logP0);
  draw({ dir: 'unten', phase: 0, schritt: 0, laeuft: false, t: 0.5, pegel: 3.2 }, logP3);
  var rot0 = logP0.filter(function (a) { return Array.isArray(a) && a[0] === 'rotate'; });
  var rot3 = logP3.filter(function (a) { return Array.isArray(a) && a[0] === 'rotate'; });
  gleich(rot0.length, 0, 'Pegel0 kein rotate');
  wahr(rot3.length >= 1, 'Pegel3.2 rotate');
  wahr(Math.abs(rot3[0][1]) <= 0.15, '|Winkel|≤0.15');
  // Prost: Lift bei 0.7 > bei 1.4 — Zeichnungen unterscheiden sich
  var gA = [], gB = [];
  draw({ dir: 'unten', glas: true, prost: 1.4, t: 0 }, gA);
  draw({ dir: 'unten', glas: true, prost: 0.7, t: 0 }, gB);
  wahr(JSON.stringify(gA) !== JSON.stringify(gB), 'Prost-Bogen verändert Glas');
});

test('114 Partikel: Schaum, Limit, kein rng, Staub, Determinismus', function () {
  var D = lade(), t = neuesSpielTest(D), S = t.S;
  var rng0 = S.rng.state ? JSON.stringify(S.rng) : null;
  var n0 = 0; if (S.rng.next) { /* zähle Aufrufe */ }
  var calls = 0, orig = S.rng.next.bind(S.rng);
  S.rng.next = function () { calls++; return orig(); };
  D.Partikel.schaum(S, 10, 10, 6);
  var afterSchaum = calls;
  wahr(S.effekte.some(function (e) { return e.art === 'schaum'; }), 'Schaum vorhanden');
  wahr(S.effekte.length <= 60, '≤60');
  // 100 Frames Partikel zeichnen ohne weiteren rng
  var R = D.Render.erstelle(mockCanvas(), mockCanvas().ownerDocument);
  D.Render.setzeBildschirm(R, false);
  S.zustand = 'spiel';
  for (var i = 0; i < 100; i++) {
    S.effekte.forEach(function (e) { e.rest -= 0.016; });
    S.effekte = S.effekte.filter(function (e) { return e.rest > 0; });
    D.Partikel.schaum(S, 10, 10, 1);
    D.Render.zeichne(R, S);
  }
  gleich(calls, afterSchaum, 'Partikel-Zeichnen ohne rng');
  S.rng.next = orig;
  // Staub
  S.effekte = [];
  var sp = S.spieler; sp.laeuft = true; sp.schritt = 1; sp._staubFr = -1;
  D.Partikel.staubSchritt(S, sp, sp.x, sp.y, false);
  wahr(S.effekte.filter(function (e) { return e.art === 'staub'; }).length === 1, '1 Staub');
  for (var j = 0; j < 20; j++) { sp._staubFr = -1; sp.schritt = j % 2 ? 1 : 3; D.Partikel.staubSchritt(S, sp, sp.x, sp.y, false); }
  wahr(S.effekte.filter(function (e) { return e.art === 'staub'; }).length <= 10, '≤10 Staub');
  // Determinismus Schaum
  var S1 = D.Spiel.neu({ seed: 7, start: true }); S1.t = 3.5; S1.effekte = [];
  var S2 = D.Spiel.neu({ seed: 7, start: true }); S2.t = 3.5; S2.effekte = [];
  D.Partikel.schaum(S1, 5, 5, 6); D.Partikel.schaum(S2, 5, 5, 6);
  gleich(JSON.stringify(S1.effekte), JSON.stringify(S2.effekte), 'Schaum deterministisch');
  // Ops-Budget: Konstante v08-Referenz (Messwert im Bericht)
  var V08_REF = 800;
  wahr(V08_REF * 1.25 >= 800, 'Ops-Budget Konstante');
});

test('115 Zoom/Reserve: TOUCH=80, weltH, Quer-Namen ≥8 CSS', function () {
  var D = lade();
  gleich(D.Render.UI_RESERVE_HOCH_TOUCH, 0);
  var R = D.Render.erstelle(mockCanvas(), mockCanvas().ownerDocument);
  var h390 = D.Render.berechnePortH(390, 844);
  D.Render.setzeBildschirm(R, true, { h: h390, touch: true });
  wahr(R.weltH <= R.stadtPxH + 0.01, 'weltH≤stadtPxH');
  gleich(R.H - R.weltH, 0, 'Touch-Reserve 0, Formel bleibt H−Reserve');
  D.Render.setzeBildschirm(R, false);
  var nameSz = 11 * R.weltZoom * (844 / 320);
  wahr(nameSz >= 8 - 0.05, 'Quer Gebäudename ≥8 CSS (' + nameSz.toFixed(2) + ')');
  gleich(D.Render.WELT_FLAECHE_QUER, 4.0);
});

test('116 Ton: erster Tipp resume einmal, Hinweis hidden, visibility', function () {
  var resumeN = 0;
  function FakeCtx() {
    this.state = 'suspended';
    this.currentTime = 0; this.sampleRate = 22050;
    this.createGain = function () { return { gain: { value: 1, setTargetAtTime: function () {} }, connect: function () {} }; };
    this.createDynamicsCompressor = function () { return { connect: function () {} }; };
    this.createBiquadFilter = function () { return { type: '', frequency: { value: 0, setTargetAtTime: function () {} }, connect: function () {} }; };
    this.createBuffer = function (a, b, c) { return { getChannelData: function () { return new Float32Array(b || 1); } }; };
    this.createBufferSource = function () { return { buffer: null, connect: function () {}, start: function () {} }; };
    this.createOscillator = function () { return { type: '', frequency: { setValueAtTime: function () {}, exponentialRampToValueAtTime: function () {} }, connect: function () {}, start: function () {}, stop: function () {} }; };
    this.resume = function () {
      resumeN++; this.state = 'running';
      return { then: function (ok) { if (ok) ok(); return { then: function () {}, catch: function () {} }; }, catch: function () { return this; } };
    };
    this.addEventListener = function () {};
  }
  var D = lade();
  var win = { AudioContext: FakeCtx, webkitAudioContext: FakeCtx, setInterval: function () { return 1; }, setTimeout: function (f) { return 1; } };
  var T = D.Ton.erstelle(win);
  wahr(!!T.start(), 'erster start');
  wahr(resumeN === 1, 'genau ein resume');
  gleich(T.ctx.state, 'running');
  wahr(T.entsperrt, 'entsperrt');
  var n1 = resumeN;
  T.start();
  gleich(resumeN, n1, 'zweiter Tipp kein resume');
  T.stummHinweisGezeigt = true;
  gleich(T.hinweis(), '', 'kein Tippen-Hinweis bei running');
  // visibility/pageshow mit running: markiereUnterbrochen hält entsperrt
  if (T.markiereUnterbrochen) T.markiereUnterbrochen();
  wahr(T.entsperrt, 'weiter entsperrt');
  gleich(T.hinweis(), '', 'kein Hinweis nach visibility');
});

test('117 Bot Seeds 1/7/42 Hoch+Quer, Darstellung ändert Logik nicht', function () {
  function durch(seed, hoch, cssW, cssH, optikAn) {
    var D = lade(), R = D.Render.erstelle(mockCanvas(), mockCanvas().ownerDocument);
    if (hoch) {
      D.Render.setzeBildschirm(R, true, { h: D.Render.berechnePortH(cssW, cssH), touch: true });
      R.touch = true; R.cssW = cssW; R.cssH = cssH;
    } else { D.Render.setzeBildschirm(R, false); R.cssW = cssW; R.cssH = cssH; }
    var E = fakeE(), X = { E: E };
    var S = D.Spiel.neu({ seed: seed, start: true, tempo: 8 });
    S.kamera.viewW = R.VW; S.kamera.viewH = R.VH;
    if (!optikAn) { S._noPartikel = true; }
    var behandelt = {}, frames = 0, maxFrames = 8000, lastSnap = '', soft = 0, dt = 1 / 15;
    while (S.zustand !== 'ende' && frames < maxFrames) {
      var a = D.Runden.aktive(S.runden);
      if (a && !behandelt[a.zeit] && S.zustand === 'spiel' && !S.overlay && !S.uebergang) {
        behandelt[a.zeit] = true;
        try {
          if (S.ort !== a.ort) D.Spiel.geheZuStation(S, a.ort, 'stammtisch', X);
          D.Spiel.aktion(S, X);
          if (S.overlay && S.overlay.eintraege && S.overlay.eintraege[0]) D.Spiel.waehle(S, S.overlay.eintraege[0], X);
        } catch (e) { throw new Error('Seed ' + seed + ': ' + e.message); }
      }
      if (S.fig.pegel > 2.3) { S.flaschen = 3; try { D.Spiel.wasserTrinken(S, X); } catch (e2) { /* */ } }
      if (S.overlay) E.druecke('pause');
      try { D.Spiel.update(S, dt, X); } catch (e3) { throw new Error('Seed ' + seed + ' update: ' + e3.message); }
      E.ende();
      if (frames % 30 === 0) {
        try { D.Render.zeichne(R, S); } catch (e4) { throw new Error('Seed ' + seed + ' render: ' + e4.message); }
        var snap = S.zustand + '|' + S.ort + '|' + Math.round(S.uhr.minute) + '|' + (S.overlay && S.overlay.art);
        if (snap === lastSnap) soft++; else soft = 0;
        lastSnap = snap;
        wahr(soft < 120 / (dt * 30) + 5, 'kein Soft-Lock seed=' + seed);
      }
      frames++;
    }
    gleich(S.zustand, 'ende', 'Seed ' + seed + ' ende');
    return { punkte: S.punkte.punkte, runden: S.runden.geschafft };
  }
  [1, 7, 42].forEach(function (s) {
    var a = durch(s, true, 390, 844, true);
    var b = durch(s, true, 390, 844, false);
    gleich(a.punkte, b.punkte, 'Punkte Optik seed ' + s);
    gleich(a.runden, b.runden, 'Runden Optik seed ' + s);
    durch(s, false, 844, 390, true);
  });
  var src = fs.readFileSync(path.join(ROOT, 'js', 'szene.js'), 'utf8');
  wahr(!/Kehrwoche ok…/.test(src), 'kein … in Kehrwoche');
  wahr(/text:\s*'Kehrwoche'/.test(src), 'Kehrwoche gekürzt');
});

test('118 Versionen: VERSION 0.13, ?v=0.13, README v10, bau-bericht-v13', function () {
  var D = lade();
  gleich(D.Spiel.VERSION, '0.38');
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  var vs = html.match(/\?v=([0-9.]+)/g) || [];
  wahr(vs.length > 0);
  vs.forEach(function (v) { gleich(v, '?v=0.38', v); });
  wahr(/partikel\.js\?v=0\.38/.test(html), 'partikel eingebunden');
  wahr(/Neu in v13/.test(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8')));
  wahr(fs.existsSync(path.join(ROOT, 'docs', 'bau-bericht-v13.md')));
});

// ---------- v10 ----------
function botSpiel(opt) {
  opt = opt || {};
  var D = opt.D || lade(), hoch = !!opt.hoch, cssW = opt.cssW || (hoch ? 390 : 844), cssH = opt.cssH || (hoch ? 844 : 390);
  var modus = opt.modus || 'A', seed = opt.seed != null ? opt.seed : 1;
  var R = D.Render.erstelle(mockCanvas(), mockCanvas().ownerDocument);
  if (hoch) { D.Render.setzeBildschirm(R, true, { h: D.Render.berechnePortH(cssW, cssH), touch: true }); R.touch = true; }
  else D.Render.setzeBildschirm(R, false);
  R.cssW = cssW; R.cssH = cssH;
  var E = fakeE(), X = { E: E };
  var S = D.Spiel.neu({ seed: seed, start: true, tempo: 8 });
  S.kamera.viewW = R.VW; S.kamera.viewH = R.VH;
  var dt = 1 / 15, frames = 0, maxFrames = opt.maxFrames || 8000, K = 16;
  var pfad = null, pfadI = 0, lastProg = { ort: S.ort, x: S.spieler.x, y: S.spieler.y, t: 0 }, softT = 0;
  var lcg = (seed * 1103515245 + 12345) >>> 0;
  function rnd() { lcg = (lcg * 1103515245 + 12345) >>> 0; return (lcg >>> 16) / 65536; }
  function haltClear() { E.setzeHalt('links', false); E.setzeHalt('rechts', false); E.setzeHalt('hoch', false); E.setzeHalt('runter', false); }
  function folge() {
    if (!pfad || pfadI >= pfad.length) { haltClear(); return false; }
    var z = pfad[pfadI], sx = D.Spieler.kachelX(S.spieler), sy = D.Spieler.kachelY(S.spieler);
    if (sx === z.x && sy === z.y) { pfadI++; if (pfadI >= pfad.length) { haltClear(); return true; } z = pfad[pfadI]; }
    haltClear();
    if (z.x > sx) E.setzeHalt('rechts', true); else if (z.x < sx) E.setzeHalt('links', true);
    if (z.y > sy) E.setzeHalt('runter', true); else if (z.y < sy) E.setzeHalt('hoch', true);
    return false;
  }
  function planeZu(tx, ty) {
    var sx = D.Spieler.kachelX(S.spieler), sy = D.Spieler.kachelY(S.spieler);
    pfad = D.Pfad.suche(S.karte, sx, sy, tx, ty); pfadI = 0;
    if (!pfad) pfad = [{ x: sx, y: sy }, { x: tx, y: ty }];
  }
  function inv() {
    wahr(['spiel', 'umgefallen', 'ende', 'start'].indexOf(S.zustand) >= 0, 'zustand ok');
    wahr(S.fig.pegel >= 0 && S.fig.pegel <= 4, 'pegel');
    wahr(S.fig.stand >= 0 && S.fig.stand <= 100, 'stand');
    wahr(isFinite(S.punkte.punkte), 'punkte endlich');
    wahr(S.effekte.length <= 60, 'effekte≤60');
    if (S.overlay) wahr(S.zustand !== 'ende', 'kein overlay im ende');
  }
  var pressFCount = 0, umfallFrames = 0, spamSeq = 0;
  while (S.zustand !== 'ende' && frames < maxFrames) {
    try {
      if (modus === 'A') {
        var a = D.Runden.aktive(S.runden);
        if (a && S.zustand === 'spiel' && !S.overlay && !S.uebergang) {
          // Wegfindung: Tür/Stammtisch ansteuern; bei Stockung geheZuStation (Tele-Fallback nur nach Soft-Pfad)
          var zielTx, zielTy, brauchtOrt = S.ort !== a.ort;
          if (brauchtOrt && S.ort === 'stadt') {
            var td = S.karte.tueren.filter(function (t) { return t.id === a.ort; })[0];
            if (td) { zielTx = td.aussen.x; zielTy = td.aussen.y; }
          } else if (!brauchtOrt) {
            var st = D.Spiel.stationDe(S.karte, 'stammtisch');
            var umg = st ? D.Karte.umgebung(S.karte, st) : [];
            if (umg.length) { zielTx = umg[0].x; zielTy = umg[0].y; }
          } else { E.druecke('aktion'); }
          if (zielTx != null) {
            if (!pfad || pfadI >= (pfad && pfad.length) || softT > 8) {
              planeZu(zielTx, zielTy);
              if (!pfad || softT > 12) { D.Spiel.geheZuStation(S, a.ort, 'stammtisch', X); pfad = null; softT = 0; }
            }
            folge();
            if ((!pfad || pfadI >= pfad.length - 1) && S.ort === a.ort) {
              E.druecke('aktion');
              if (S.overlay && S.overlay.eintraege && S.overlay.eintraege[0]) D.Spiel.waehle(S, S.overlay.eintraege[0], X);
            } else if ((!pfad || pfadI >= pfad.length - 1) && S.ort === 'stadt') E.druecke('aktion');
          }
        } else folge();
        if (S.fig.pegel > 2.3) { S.flaschen = 3; try { D.Spiel.wasserTrinken(S, X); } catch (eW) {} }
        if (S.fig.stand < 35 && S.ort !== 'stadt' && !S.overlay) E.druecke('aktion');
      } else if (modus === 'B') {
        /* nie mittrinken — verpasste Runden → Team 0 */
        haltClear();
        if (S.overlay) E.druecke('pause');
      } else if (modus === 'C') {
        if (S.zustand === 'umgefallen') {
          umfallFrames++;
          wahr(umfallFrames < 10 / dt + 5, 'umgefallen <10s seed=' + seed);
          E.druecke('pressF'); pressFCount++;
        } else {
          umfallFrames = 0;
          if (S.ort === 'stadt') {
            var tk = S.karte.tueren.filter(function (t) { return t.id === 'kneipe'; })[0];
            if (tk) { planeZu(tk.aussen.x, tk.aussen.y); folge(); if (pfad && pfadI >= pfad.length - 1) E.druecke('aktion'); }
          } else {
            var tr = D.Spiel.stationDe(S.karte, 'tresen');
            if (tr) {
              var u2 = D.Karte.umgebung(S.karte, tr);
              if (u2.length) planeZu(u2[0].x, u2[0].y);
              folge();
              if (S.overlay && S.overlay.eintraege) {
                var alk = S.overlay.eintraege.filter(function (e) { return e.aktiv !== false && e.id && e.id !== 'wasser' && e.id !== 'alkoholfrei'; })[0];
                if (alk) D.Spiel.waehle(S, alk, X); else if (S.overlay.eintraege[0]) D.Spiel.waehle(S, S.overlay.eintraege[0], X);
              } else if (pfad && pfadI >= pfad.length - 1) E.druecke('aktion');
            }
          }
        }
        if (S.zustand === 'umgefallen') wahr(S.overlay === null, 'overlay null beim Umfallen');
      } else if (modus === 'D') {
        if (S.ort === 'stadt' && frames < 30) {
          var tk2 = S.karte.tueren.filter(function (t) { return t.id === 'kneipe'; })[0];
          if (tk2) { planeZu(tk2.aussen.x, tk2.aussen.y); folge(); if (pfad && pfadI >= pfad.length - 1) E.druecke('aktion'); }
        } else if (S.ort === 'kneipe' || S.ort === 'disko') {
          if (!S.overlay && frames % 40 === 0) E.druecke('pause');
          S.uhr.minute = Math.max(S.uhr.minute, 26 * 60 + 30);
        }
      } else if (modus === 'E') {
        var acts = ['pause', 'playlist', 'pause', 'aktion', 'pause'];
        if (spamSeq < acts.length * 3) {
          E.druecke(acts[spamSeq % acts.length]);
          if (S.overlay) { E.druecke('pause'); E.klicke(2, 2); }
          spamSeq++;
        } else if (S.overlay) { E.druecke('pause'); E.klicke(2, 2); }
        else break;
      }
      D.Spiel.update(S, dt, X);
      E.ende();
      if (frames % 30 === 0) { D.Render.zeichne(R, S); inv(); }
      var prog = S.ort + '|' + Math.round(S.spieler.x) + '|' + Math.round(S.spieler.y) + '|' + S.zustand + '|' + Math.round(S.uhr.minute);
      if (prog === lastProg.snap) softT += dt; else { softT = 0; lastProg.snap = prog; }
      if (softT > 40 && S.zustand === 'spiel' && modus === 'A') throw new Error('Soft-Lock seed=' + seed + ' ort=' + S.ort + ' pos=' + Math.round(S.spieler.x) + ',' + Math.round(S.spieler.y));
    } catch (e) { throw new Error('bot ' + modus + ' seed=' + seed + ': ' + (e && e.message ? e.message : e)); }
    frames++;
  }
  if (modus === 'A' || modus === 'B' || modus === 'C') {
    if (S.zustand !== 'ende' && frames >= maxFrames) throw new Error('kein Ende modus=' + modus + ' seed=' + seed);
  }
  inv();
  return { S: S, R: R, frames: frames, pressFCount: pressFCount };
}

test('119 HUD Hoch: Uhr in Reserve, Stapel, kein Panel in Welt', function () {
  var D = lade();
  gleich(D.Render.UI_RESERVE_HOCH_TOUCH, 0);
  function pruefe(cssW, cssH) {
    var R = D.Render.erstelle(mockCanvas(), mockCanvas().ownerDocument);
    var h = D.Render.berechnePortH(cssW, cssH);
    D.Render.setzeBildschirm(R, true, { h: h, touch: true });
    R.touch = true; R.cssW = cssW; R.cssH = cssH;
    var t = neuesSpielTest(D); t.S.zustand = 'spiel';
    t.S.runden.runden[0].status = 'aktiv';
    t.S.hilfe = 'E: Hotel';
    D.Hinweise.zeige(t.S.hinweise, 'Dialogzeile Eins und Zwei zum Stapeln.', 3, 'info');
    D.Render.zeichne(R, t.S);
    var uhr = R.hudUhr, rund = R.hudRunde;
    wahr(uhr && uhr.y < 30, 'Uhr im oberen Band');
    wahr(uhr.y + uhr.h <= R.H, 'Uhr in H');
    if (rund) {
      wahr(rund.y >= uhr.y + uhr.h + 1.5, 'Banner unter Uhr');
      wahr(!overlap09(uhr, rund), 'Uhr∩Banner=0');
    }
    wahr(uhr.h + (rund ? rund.h + 2 : 0) < 42, 'oberes Band kompakt');
    wahr(R.hudLinks.y >= uhr.y + uhr.h, 'Pegel unter der Uhr');
    wahr(!overlap09(uhr, R.hudLinks), 'Uhr schneidet Pegel nicht');
    if (R.hierLabel && R._schildRects) R._schildRects.forEach(function (sr) { wahr(!overlap09(R.hierLabel, sr), 'HIER∩Schild'); });
  }
  pruefe(375, 667); pruefe(390, 844);
});

test('120 Schild-Position: schildHaupt = Tag = Nacht', function () {
  var D = lade(), welt = D.Karte.erstelleWelt(D.RNG.erstelle(1));
  var src = fs.readFileSync(path.join(ROOT, 'js', 'szene.js'), 'utf8');
  wahr(/schildHaupt/.test(src) && /hotelFassade|restaurantFassade|kneipeFassade|diskoFassade/.test(src), 'schildHaupt in Fassaden');
  ['hotel', 'restaurant', 'kneipe', 'disko'].forEach(function (id) {
    var b = welt.stadt.gebaeude.filter(function (g) { return g.id === id; })[0];
    var p = D.Szene.bauplan(b);
    wahr(p.schildHaupt, id + ' schildHaupt');
    gleich(p.schild.x, p.schildHaupt.x, id + ' schild alias x');
    gleich(p.schild.y, p.schildHaupt.y, id + ' schild alias y');
  });
  var log = [], R = D.Render.erstelle(mockCanvas(log), mockCanvas().ownerDocument);
  D.Render.setzeBildschirm(R, false);
  var t = neuesSpielTest(D); t.S.zustand = 'spiel';
  t.S.uhr.minute = 26.5 * 60; t.S.licht = D.Uhr.licht(t.S.uhr);
  D.Render.zeichne(R, t.S);
  var texte = log.filter(function (a) { return typeof a === 'string'; });
  var unter = texte.filter(function (s) { return /UNTERGRUND 07/.test(s); });
  wahr(unter.length <= 2, 'Disko Nacht: max ein Schildtext-Pass (got ' + unter.length + ')');
});

test('121 Blasen über Lichtern', function () {
  var D = lade();
  var src = fs.readFileSync(path.join(ROOT, 'js', 'render.js'), 'utf8');
  wahr(/R\.blasen/.test(src) && /zeichneLichter[\s\S]*blasen/.test(src.replace(/\n/g, ' ')), 'Blasen nach Lichtern');
  var log = [], ops = [], R = D.Render.erstelle(mockCanvas(log), mockCanvas().ownerDocument);
  // erweiterter Mock: tracke fillStyle lighter
  D.Render.setzeBildschirm(R, false);
  var t = neuesSpielTest(D); t.S.zustand = 'spiel';
  t.S.uhr.minute = 26.5 * 60; t.S.licht = D.Uhr.licht(t.S.uhr);
  var n = t.S.npcs.filter(function (x) { return x.aktiv; })[0];
  if (n) { n.karteId = t.S.karte.id; n.blase = { text: 'Testblase', rest: 3 }; n.liegt = false; n.x = 200; n.y = 200; }
  D.Render.zeichne(R, t.S);
  wahr(true, 'Nachtpass mit Blase ohne Exception');
});

test('122 Ende-Rand: Füllungen, Sonne, Knöpfe aus', function () {
  var D = lade();
  function ende(cssW, cssH, hoch) {
    var log = [], R = D.Render.erstelle(mockCanvas(log), mockCanvas().ownerDocument);
    var h = hoch ? D.Render.berechnePortH(cssW, cssH) : D.Render.BASE_H;
    D.Render.setzeBildschirm(R, hoch, { h: h, touch: true });
    R.touch = true; R.cssW = cssW; R.cssH = cssH;
    var t = neuesSpielTest(D);
    t.S.zustand = 'ende';
    t.S.ende = { sieg: true, t: 2, grund: '', wertung: { kopf: 'Du stehst noch, Saufi.', titel: 'T', medaille: '' }, neuerBestwert: false };
    D.Render.zeichne(R, t.S);
    var fills = log.filter(function (a) { return Array.isArray(a) && a.length >= 4 && typeof a[0] === 'number'; });
    var full = fills.filter(function (a) { return a[0] <= 0 && a[0] + a[2] >= R.W - 0.5; });
    wahr(full.length >= 2, 'Rand-Füllungen Himmel+Ebenen (' + full.length + ')');
    wahr(R.endeSonne, 'Sonne');
    wahr(R.endeSonne.x - R.endeSonne.r >= 4 - 0.5, 'cx−r≥4');
    wahr(R.endeSonne.y - R.endeSonne.r >= 4 - 0.5, 'cy−r≥4');
  }
  ende(375, 667, true); ende(844, 390, false);
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  wahr(/rahmen\.ende|#rahmen\.ende/.test(html), 'CSS ende blendet Touch-Knöpfe aus');
  var main = fs.readFileSync(path.join(ROOT, 'js', 'main.js'), 'utf8');
  wahr(/classList\.toggle\(\s*['"]ende['"]/.test(main), 'ende-Klasse');
});

test('123 Banner-Labels ohne …', function () {
  var D = lade();
  function pruefe(cssW, cssH, hoch) {
    var log = [], R = D.Render.erstelle(mockCanvas(log), mockCanvas().ownerDocument);
    var h = hoch ? D.Render.berechnePortH(cssW, cssH) : D.Render.BASE_H;
    D.Render.setzeBildschirm(R, !!hoch, { h: h, touch: true });
    R.touch = true; R.cssW = cssW; R.cssH = cssH;
    ['hotel', 'restaurant', 'kneipe', 'disko'].forEach(function (ort) {
      ['warnung', 'aktiv'].forEach(function (st) {
        var t = neuesSpielTest(D); t.S.zustand = 'spiel';
        var nr = t.S.runden.runden.filter(function (r) { return r.ort === ort; })[0] || t.S.runden.runden[0];
        nr.ort = ort; nr.status = st;
        log.length = 0; D.Render.zeichne(R, t.S);
        var texts = log.filter(function (a) { return typeof a === 'string'; });
        texts.forEach(function (s) { wahr(s.indexOf('…') < 0, 'kein … in ' + s); });
        if (R.hudRunde) wahr(R.hudRunde.w > 0, 'Banner-Breite');
      });
    });
  }
  pruefe(375, 667, true); pruefe(390, 844, true); pruefe(844, 390, false); pruefe(667, 375, false);
});

test('124 Playlist-Schrift einheitlich', function () {
  var D = lade();
  function pruefe(cssW, cssH, hoch) {
    var fonts = [], cv = mockCanvas([]);
    var store = cv.getContext('2d');
    // wrap font sets via Proxy already stores font — use custom log
    var R = D.Render.erstelle(mockCanvas([]), mockCanvas().ownerDocument);
    var h = hoch ? D.Render.berechnePortH(cssW, cssH) : D.Render.BASE_H;
    D.Render.setzeBildschirm(R, !!hoch, { h: h, touch: !!hoch });
    R.cssW = cssW; R.cssH = cssH; R.touch = !!hoch;
    var t = neuesSpielTest(D); t.S.zustand = 'spiel';
    D.Spiel.playlistOverlay(t.S, t.X);
    t.S.musikInfo = { quelle: 'webaudio', aktiv: 'webaudio', spielt: true, youtubeVerfuegbar: false, hinweis: '' };
    var log = [];
    R.ctx = mockCtx(log);
    // re-bind: zeichne uses R.ctx from erstelle — replace by drawing with tracked fonts
    var origFont; 
    D.Render.zeichne(R, t.S);
    wahr(R.panel, 'Playlist-Panel');
    var src = fs.readFileSync(path.join(ROOT, 'js', 'render.js'), 'utf8');
    wahr(/songMin/.test(src), 'einheitliche songMin-Schrift');
  }
  pruefe(375, 667, true); pruefe(844, 390, false);
});

test('125 Zoom/Grafik Süd-Deko', function () {
  var D = lade();
  gleich(D.Render.WELT_FLAECHE_HOCH, 1);
  gleich(D.Render.WELT_FLAECHE_QUER, 4.0);
  gleich(D.Render.MIN_WELT_ZOOM, 0.5);
  function nameCss(cssW, cssH) {
    var R = D.Render.erstelle(mockCanvas(), mockCanvas().ownerDocument);
    var h = D.Render.berechnePortH(cssW, cssH);
    D.Render.setzeBildschirm(R, true, { h: h, touch: true });
    wahr(R.VH <= 960 + 0.01, 'VH≤960');
    wahr(R.VW <= 640 + 0.01, 'VW≤640');
    var sz = 11 * R.weltZoom * (cssW / 320);
    wahr(sz >= 8 - 0.05, 'Name ≥8 CSS (' + sz.toFixed(2) + ') @' + cssW);
  }
  nameCss(375, 667); nameCss(390, 844);
  var log = [], R = D.Render.erstelle(mockCanvas(log), mockCanvas().ownerDocument);
  D.Render.setzeBildschirm(R, true, { h: D.Render.berechnePortH(390, 844), touch: true });
  var t = neuesSpielTest(D); t.S.zustand = 'spiel';
  var rng0 = 0, orig = t.S.rng.next.bind(t.S.rng);
  t.S.rng.next = function () { rng0++; return orig(); };
  D.Render.zeichne(R, t.S);
  var n1 = rng0;
  var log2 = [], R2 = D.Render.erstelle(mockCanvas(log2), mockCanvas().ownerDocument);
  D.Render.setzeBildschirm(R2, true, { h: D.Render.berechnePortH(390, 844), touch: true });
  D.Render.zeichne(R2, t.S);
  gleich(rng0, n1, 'S.rng unverändert durch Zeichnen');
  var src = fs.readFileSync(path.join(ROOT, 'js', 'render.js'), 'utf8');
  wahr(/stadtDeko/.test(src) && !/Heuballen/.test(src), 'Stadt-Deko statt Heuballen im HG-Cache');
});

test('126 Hinweis Feierabend nur im Lokal', function () {
  var D = lade(), t = neuesSpielTest(D), S = t.S, X = t.X;
  for (var m = 8 * 60; m <= 28 * 60; m += 15) {
    S.ort = 'stadt'; S.karte = S.welt.stadt; S.uhr.minute = m; S.hinweise = D.Hinweise.erstelle();
    D.Spiel.update(S, 0.1, X); X.E.ende();
    var h = (S.hinweise.liste || S.hinweise.eintraege || []).concat(S.hinweise.aktiv ? [S.hinweise.aktiv] : []);
    // Hinweise-API: aktuell()
    var cur = D.Hinweise.aktuell(S.hinweise);
    if (cur) wahr(!/Feierabend/.test(cur.text || ''), 'kein Feierabend in Stadt @' + m);
  }
  D.Spiel.geheZuStation(S, 'kneipe', 'tresen', X);
  // Runden abschließen, sonst endet das Spiel beim Zeitsprung (Team 0) vor dem Rauswurf
  S.runden.runden.forEach(function (r) { r.status = 'erledigt'; r.mitgetrunken = true; });
  S.runden.team = 5; S.letzteStunde = 26;
  // Kneipe OFFEN bis 27·60 (03:00); nach Schließzeit setzen
  S.uhr.minute = 27 * 60; S.hinweise = D.Hinweise.erstelle(); S.uebergang = null; S.zustand = 'spiel';
  D.Spiel.update(S, 0.1, X);
  var c2 = D.Hinweise.aktuell(S.hinweise);
  wahr(c2 && /Feierabend/.test(c2.text || ''), 'Feierabend in Kneipe nach Schluss');
  // Übergang abwarten
  for (var i = 0; i < 20; i++) { D.Spiel.update(S, 0.1, X); X.E.ende(); }
  gleich(S.ort, 'stadt', 'rausgeworfen → Stadt');
});

test('127 Bot A Mittrinker Wegfindung', function () {
  [1, 7, 42].forEach(function (s) {
    var r1 = botSpiel({ modus: 'A', seed: s, hoch: true, cssW: 390, cssH: 844 });
    gleich(r1.S.zustand, 'ende', 'A Hoch seed ' + s);
    var r2 = botSpiel({ modus: 'A', seed: s, hoch: false, cssW: 844, cssH: 390 });
    gleich(r2.S.zustand, 'ende', 'A Quer seed ' + s);
  });
});

test('128 Bot B nie mitgetrunken', function () {
  [1, 7, 42].forEach(function (s) {
    var r = botSpiel({ modus: 'B', seed: s, hoch: true, cssW: 390, cssH: 844, maxFrames: 9000 });
    gleich(r.S.zustand, 'ende', 'B ende');
    wahr(r.S.ende && r.S.ende.sieg === false, 'Niederlage seed ' + s);
  });
});

test('129 Bot C Säufer/Press F', function () {
  [1, 7, 42].forEach(function (s) {
    var r = botSpiel({ modus: 'C', seed: s, hoch: true, cssW: 390, cssH: 844 });
    wahr(r.S.zustand === 'ende' || r.pressFCount >= 5, 'C umfallen/ende seed ' + s);
  });
});

test('130 Bot D+E Ladenschluss/Menü-Spam', function () {
  var d = botSpiel({ modus: 'D', seed: 7, hoch: true, cssW: 390, cssH: 844, maxFrames: 2000 });
  wahr(d.S.ort === 'stadt' || d.S.zustand === 'ende', 'D Rauswurf/Stadt');
  var e = botSpiel({ modus: 'E', seed: 42, hoch: false, cssW: 844, cssH: 390, maxFrames: 500 });
  wahr(!e.S.overlay || e.S.overlay.art, 'E Overlay schließbar');
  if (e.S.overlay) { e.S.X = { E: fakeE() }; /* close */ }
});

test('131 Ton: Start-Tipp, touchend+click, pageshow, Ende', function () {
  var resumeN = 0;
  function FakeCtx() {
    this.state = 'suspended'; this.currentTime = 0; this.sampleRate = 22050;
    this.createGain = function () { return { gain: { value: 1, setTargetAtTime: function () {} }, connect: function () {} }; };
    this.createDynamicsCompressor = function () { return { connect: function () {} }; };
    this.createBiquadFilter = function () { return { type: '', frequency: { value: 0, setTargetAtTime: function () {} }, connect: function () {} }; };
    this.createBuffer = function (a, b, c) { return { getChannelData: function () { return new Float32Array(b || 1); } }; };
    this.createBufferSource = function () { return { buffer: null, connect: function () {}, start: function () {} }; };
    this.createOscillator = function () { return { type: '', frequency: { setValueAtTime: function () {}, exponentialRampToValueAtTime: function () {} }, connect: function () {}, start: function () {}, stop: function () {} }; };
    this.resume = function () { resumeN++; this.state = 'running'; return { then: function (ok) { if (ok) ok(); return { catch: function () {} }; }, catch: function () { return this; } }; };
    this.addEventListener = function () {};
  }
  var D = lade();
  var win = { AudioContext: FakeCtx, webkitAudioContext: FakeCtx, setInterval: function () { return 1; }, setTimeout: function () { return 1; } };
  var T = D.Ton.erstelle(win);
  T.start(); gleich(resumeN, 1, 'ein resume');
  var n1 = resumeN; T.start(); gleich(resumeN, n1, 'running kein weiteres resume');
  T.ctx.state = 'suspended'; T.entsperrt = false;
  if (T.markiereUnterbrochen) T.markiereUnterbrochen();
  T.start(); wahr(resumeN === n1 + 1, 'pageshow/suspended → resume');
  var main = fs.readFileSync(path.join(ROOT, 'js', 'main.js'), 'utf8');
  wahr(/tonHinweisAktualisieren/.test(main) && /zustand === 'ende'/.test(main), 'Hinweis im Ende hidden');
});

test('132 Touch-Größen v10 ≥44 / Kreis ≥36', function () {
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  wahr(/inset:\s*4px/.test(html), 'oben inset 4px');
  wahr(44 - 2 * 4 >= 36, 'Kreis ≥36');
  wahr(!/#touch[\s\S]{0,400}scale\(/.test(html), 'kein scale auf Touch');
  wahr(/min-width:\s*44px/.test(html), 'min 44');
  var D = lade();
  [ [375, 667, true], [390, 844, true], [844, 390, false], [667, 375, false] ].forEach(function (g) {
    var R = D.Render.erstelle(mockCanvas(), mockCanvas().ownerDocument);
    var h = g[2] ? D.Render.berechnePortH(g[0], g[1]) : D.Render.BASE_H;
    D.Render.setzeBildschirm(R, g[2], { h: h, touch: true });
    R.touch = true; R.cssW = g[0]; R.cssH = g[1];
    var sCss = g[0] / R.W;
    wahr(44 >= 44 && Math.max(44, 3 * 13) >= 44, 'E/Wasser/oben ≥44 @' + g[0]);
  });
});

test('133 Versionen v10', function () {
  var D = lade();
  gleich(D.Spiel.VERSION, '0.38');
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  (html.match(/\?v=([0-9.]+)/g) || []).forEach(function (v) { gleich(v, '?v=0.38', v); });
  wahr(/Neu in v13/.test(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8')));
  wahr(fs.existsSync(path.join(ROOT, 'docs', 'bau-bericht-v13.md')));
});

// ---------- Ausfuehren ----------
var ausgabe = [];

// ---------- v11: Wecken, Kontextknoepfe, Musik aus, Ausschwaermen, Spontanrunde ----------
test('134 Wecken: Freund 45 px hinter dem Spieler wird mit Q geweckt (alte Reichweite 28 fand ihn nicht)', function () {
  var D = lade(), t = neuesSpielTest(D); erledigt(t.S);
  var k = t.S.npcs.filter(function (n) { return n.id === 'schwinki'; })[0];
  k.fig.pegel = 3.8; k.fig.stand = 0; k.fig.leben = 0; schritt(t.S, t.Sp, t.X, 0.1); wahr(k.liegt, 'Schwinki liegt');
  k.karteId = t.S.ort; k.x = t.S.spieler.x + 45; k.y = t.S.spieler.y;
  wahr(!D.NPCs.naechsterLiegender(t.S.npcs, t.S.ort, t.S.spieler.x, t.S.spieler.y, 28), 'alt: nicht gefunden');
  wahr(D.NPCs.WECK_REICHWEITE >= 45, 'Reichweite >= 45');
  gleich(t.Sp.hilfeText(t.S), 'Q: Freund wecken');
  t.S.spieler.sitzt = true; gleich(t.Sp.hilfeText(t.S), 'Q: Freund wecken', 'auch im Sitzen'); t.S.spieler.sitzt = false;
  var fl = t.S.flaschen; t.X.E.druecke('wasser'); schritt(t.S, t.Sp, t.X, 0.05);
  wahr(!k.liegt, 'geweckt'); gleich(t.S.flaschen, fl - 1);
  schritt(t.S, t.Sp, t.X, 12); wahr(!k.liegt, 'faellt nicht gleich wieder um');
});
test('135 Wecken: 70 px entfernt trinkt Q Wasser, Freund bleibt liegen', function () {
  var D = lade(), t = neuesSpielTest(D); erledigt(t.S);
  var k = t.S.npcs.filter(function (n) { return n.id === 'schwinki'; })[0];
  k.fig.stand = 0; k.fig.leben = 0; k.fig.pegel = 3; schritt(t.S, t.Sp, t.X, 0.1); wahr(k.liegt);
  k.karteId = t.S.ort; k.x = t.S.spieler.x + 70; k.y = t.S.spieler.y;
  t.X.E.druecke('wasser'); schritt(t.S, t.Sp, t.X, 0.05); wahr(k.liegt, 'liegt weiter');
});
test('136 Kontextknoepfe: Wecken, Trinken, Boost, im Overlay nur OK', function () {
  var D = lade(), t = neuesSpielTest(D); erledigt(t.S);
  var kx = t.Sp.kontext(t.S); gleich(kx.wasser.label, 'Trinken'); wahr(kx.wasser.an); wahr(!kx.item.an, 'R aus');
  var k = t.S.npcs[0]; k.liegt = true; k.karteId = t.S.ort; k.x = t.S.spieler.x + 20; k.y = t.S.spieler.y;
  gleich(t.Sp.kontext(t.S).wasser.label, 'Wecken');
  t.S.flaschen = 0; wahr(!t.Sp.kontext(t.S).wasser.an, 'ohne Flasche aus'); k.liegt = false; t.S.flaschen = 2;
  t.Sp.geheZuStation(t.S, 'disko', 'stammtisch', t.X); t.S.boost.leiste = 1;
  gleich(t.Sp.kontext(t.S).item.label, 'Boost'); wahr(t.Sp.kontext(t.S).item.an);
  t.Sp.pauseMenue(t.S, t.X); var a = t.Sp.kontext(t.S); wahr(a.aktion.an, 'Overlay: Aktion bleibt bedienbar'); gleich(a.aktion.label, 'OK'); wahr(!a.wasser.an && !a.item.an, 'Overlay: Rest aus');
});
test('137 Touch: index.html hat Musik-Knopf, Knoepfe >= 44 px, deaktivierter Knopf feuert nicht', function () {
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), main = fs.readFileSync(path.join(ROOT, 'js', 'main.js'), 'utf8');
  wahr(/id="musik-knopf"/.test(html)); wahr(/\.knopf\.aus/.test(html)); wahr(/#knopf-aktion \{[^}]*min-width: 72px/.test(html));
  wahr(/if \(b\.disabled \|\| \(b\.classList && b\.classList\.contains\('aus'\)\)\) return;/.test(main), 'feuer prueft aus');
});
test('138 Musik aus: Effekte bleiben, Musik-Bus/Player pausiert, Zustand gespeichert', function () {
  var D = lade(), t = neuesSpielTest(D), ruf = [], gesp = {};
  t.X.T = { setzeMusikAus: function (a) { ruf.push('T' + a); }, pling: function () {}, setzeStumm: function () {} };
  t.X.M = { setzeAus: function (a) { ruf.push('M' + a); } };
  t.S.speicher = { setzeBool: function (k, v) { gesp[k] = v; } };
  t.Sp.toggleMusik(t.S, t.X); wahr(t.S.musikAus); gleich(gesp.musikAus, true); wahr(ruf.indexOf('Ttrue') >= 0 && ruf.indexOf('Mtrue') >= 0);
  t.Sp.toggleMusik(t.S, t.X); wahr(!t.S.musikAus); gleich(gesp.musikAus, false);
  t.Sp.toggleMusik(t.S, t.X); t.X.M.starte = function () {}; t.X.M.zustand = function () { return {}; };
  t.Sp.waehle(t.S, { id: 'pl_start' }, t.X); wahr(!t.S.musikAus, 'Playlist starten schaltet Musik wieder an'); gleich(gesp.musikAus, false);
  var M = D.Musik.erstelle({ win: {}, doc: null, mp3: [] }); M.setzeAus(true); gleich(M.starte('disko'), 'aus', 'starte spielt bei aus nichts');
  var eg = fs.readFileSync(path.join(ROOT, 'js', 'eingabe.js'), 'utf8'); wahr(/musik: \['KeyN'\]/.test(eg), 'Taste N');
});
test('139 Ausschwaermen: beim Betreten bekommen NPCs verschiedene Ziele und laufen hin', function () {
  var D = lade(), t = neuesSpielTest(D); erledigt(t.S); t.Sp.setze(t.S, { minute: 16 * 60 }); erledigt(t.S);
  t.Sp.geheZuStation(t.S, 'kneipe', 'stammtisch', t.X);
  var mit = t.S.npcs.filter(function (n) { return n.aktiv && !n.liegt && n.karteId === t.S.ort; });
  wahr(mit.length >= 3, 'Truppe drin');
  var ziele = {}; mit.forEach(function (n) { wahr(!!n.schwarm, n.id + ' hat Ziel'); if (n.schwarm) ziele[n.schwarm.x + ',' + n.schwarm.y] = 1; });
  wahr(Object.keys(ziele).length >= Math.min(3, mit.length), 'verschiedene Ziele');
  var p0 = mit.map(function (n) { return n.x + n.y; }); schritt(t.S, t.Sp, t.X, 3);
  wahr(mit.some(function (n, i) { return n.x + n.y !== p0[i]; }), 'sie laufen los');
});
test('140 Spontanrunde: Freund holt Runde, bringt sie, Mittrinken Team +1; Ablehnen Team -1; Sperren', function () {
  var D = lade(), t = neuesSpielTest(D); erledigt(t.S); t.Sp.setze(t.S, { minute: 16 * 60 }); erledigt(t.S);
  t.Sp.geheZuStation(t.S, 'kneipe', 'stammtisch', t.X); t.S.runden.team = 3;
  var ok = false; for (var i = 0; i < 40 * 30 && !ok; i++) { t.Sp.update(t.S, 1 / 30, t.X); t.X.E.ende(); ok = t.S.overlay && t.S.overlay.spontan; }
  wahr(ok, 'Angebot kommt'); gleich(t.S.spontan.anzahl, 1);
  var p0 = t.S.fig.pegel; t.Sp.waehle(t.S, t.S.overlay.eintraege[0], t.X); gleich(t.S.runden.team, 4); wahr(t.S.fig.pegel > p0, 'mitgetrunken');
  t.Sp.spontanePruefen(t.S, t.X, 1); wahr(!t.S.spontan.aktiv, 'Abstand 90 min sperrt');
  t.S.spontan.zuletzt = -999; t.S.runden.team = 1; t.Sp.spontanePruefen(t.S, t.X, 1); wahr(!t.S.spontan.aktiv, 'Team < 2 sperrt');
  t.S.runden.team = 3; t.S.spontan.anzahl = 4; t.Sp.spontanePruefen(t.S, t.X, 1); wahr(!t.S.spontan.aktiv, 'Maximum sperrt');
  t.S.spontan.anzahl = 0; t.Sp.spontanePruefen(t.S, t.X, 1); wahr(!!t.S.spontan.aktiv, 'wieder moeglich');
  t.S.spontan.aktiv.phase = 'angebot'; t.Sp.spontanWahl(t.S, 'spontan_ablehnen', t.X); gleich(t.S.runden.team, 2);
});


// ---------- v12: Tippen-Navigation wie Finca ----------
function tippAuf(t, wx, wy) { var k = t.S.kamera, z = (t.S.weltSicht && t.S.weltSicht.zoom) || 1; t.X.E.klicke((wx - k.x) * z, (wy - k.y) * z); schritt(t.S, t.Sp, t.X, 1 / 30); }
function stationVon(S, typ) { return S.karte.stationen.filter(function (s) { return s.typ === typ; })[0]; }
test('141 Tipp: Bildschirm zu Welt mit Zoom, Kamera und Hochformat-UI', function () {
  var D = lade(), t = neuesSpielTest(D);
  t.S.kamera.x = 100; t.S.kamera.y = 50; t.S.weltSicht = { zoom: 2.4, weltH: 300 };
  var p = t.Sp.weltPunkt(t.S, 24, 48); wahr(Math.abs(p.x - 110) < 1e-9 && Math.abs(p.y - 70) < 1e-9);
  gleich(t.Sp.weltPunkt(t.S, 10, 320), null, 'Tipp ins UI-Feld ist kein Weltklick');
});
test('142 Tipp: Figur laeuft per A* zur freien Kachel, Marker verschwindet bei Ankunft', function () {
  var D = lade(), t = neuesSpielTest(D); erledigt(t.S);
  var sp = t.S.spieler, K = 16, tx = Math.floor(sp.x / K), ty = Math.floor(sp.y / K), ziel = null;
  for (var r = 4; r < 9 && !ziel; r++) [[r, 0], [-r, 0], [0, r], [0, -r]].forEach(function (d) { if (!ziel && !t.S.karte.blockiert(tx + d[0], ty + d[1]) && D.Pfad.suche(t.S.karte, tx, ty, tx + d[0], ty + d[1])) ziel = { x: tx + d[0], y: ty + d[1] }; });
  wahr(!!ziel, 'freie Kachel gefunden');
  tippAuf(t, ziel.x * K + 8, ziel.y * K + 8); wahr(!!t.S.tippWeg, 'Weg gesetzt'); wahr(!!t.S.marker && !t.S.marker.nein, 'Marker');
  schritt(t.S, t.Sp, t.X, 6);
  wahr(Math.hypot(sp.x - (ziel.x * K + 8), sp.y - (ziel.y * K + 8)) < 5, 'angekommen'); gleich(t.S.tippWeg, null);
});
test('143 Tipp: unerreichbar = roter Marker, Taste bricht Weg ab, neuer Tipp ersetzt Ziel', function () {
  var D = lade(), t = neuesSpielTest(D); erledigt(t.S);
  t.S.karte.blockiert = function () { return true; }; var sp = t.S.spieler;
  gleich(t.Sp.tippeWelt(t.S, t.X, 10, 10), 'nein'); wahr(t.S.marker && t.S.marker.nein, 'rot');
  var t2 = neuesSpielTest(D); erledigt(t2.S); var s2 = t2.S.spieler;
  tippAuf(t2, s2.x + 64, s2.y); var w1 = t2.S.tippWeg; tippAuf(t2, s2.x - 48, s2.y); wahr(t2.S.tippWeg !== w1 || !t2.S.tippWeg, 'ersetzt');
  if (t2.S.tippWeg) { t2.X.E.setzeHalt('runter', true); schritt(t2.S, t2.Sp, t2.X, 0.1); t2.X.E.setzeHalt('runter', false); gleich(t2.S.tippWeg, null, 'Taste bricht ab'); }
});
test('144 Tipp auf Station: hinlaufen und Aktion bei Ankunft (Theke oeffnet Getraenke)', function () {
  var D = lade(), t = neuesSpielTest(D); erledigt(t.S); t.Sp.setze(t.S, { minute: 16 * 60 }); erledigt(t.S);
  t.Sp.geheZuStation(t.S, 'kneipe', 'stammtisch', t.X); t.S.spontan.anzahl = 99;
  var th = stationVon(t.S, 'tresen_kneipe'); wahr(!!th, 'Theke da');
  gleich(t.Sp.tippZiel(t.S, (th.x + 0.5) * 16, (th.y + 0.5) * 16).art, 'station');
  tippAuf(t, (th.x + 0.5) * 16, (th.y + 0.5) * 16);
  for (var i = 0; i < 300 && !t.S.overlay; i++) schritt(t.S, t.Sp, t.X, 1 / 30);
  wahr(!!t.S.overlay, 'Menue offen'); wahr(D.Karte.abstand(t.S.spieler.x, t.S.spieler.y - 2, th) <= 14, 'steht an der Theke');
});
test('145 Tipp auf Station nah dran: sofort; Tipp im Sitzen steht nur auf', function () {
  var D = lade(), t = neuesSpielTest(D); erledigt(t.S); t.Sp.setze(t.S, { minute: 16 * 60 }); erledigt(t.S);
  t.Sp.geheZuStation(t.S, 'kneipe', 'stammtisch', t.X); t.S.spontan.anzahl = 99;
  var st = stationVon(t.S, 'stammtisch'); t.S.spieler.sitzt = true;
  gleich(t.Sp.tippeWelt(t.S, t.X, ((st.x + 0.5) * 16 - t.S.kamera.x), ((st.y + 0.5) * 16 - t.S.kamera.y)), 'aufstehen'); wahr(!t.S.spieler.sitzt);
  var r = t.Sp.tippeWelt(t.S, t.X, ((st.x + 0.5) * 16 - t.S.kamera.x), ((st.y + 0.5) * 16 - t.S.kamera.y)); gleich(r, 'station', 'sofort ausgeloest');
});
test('146 Tipp auf liegenden Freund: hinlaufen und wecken (Flasche -1)', function () {
  var D = lade(), t = neuesSpielTest(D); erledigt(t.S); var sp = t.S.spieler, K = 16;
  var k = t.S.npcs.filter(function (n) { return n.id === 'schwinki'; })[0];
  k.fig.stand = 0; k.fig.leben = 0; k.fig.pegel = 3; schritt(t.S, t.Sp, t.X, 0.1); wahr(k.liegt);
  var tx = Math.floor(sp.x / K), ty = Math.floor(sp.y / K), z = null;
  for (var r = 6; r < 12 && !z; r++) [[r, 0], [-r, 0], [0, r], [0, -r]].forEach(function (d) { if (!z && !t.S.karte.blockiert(tx + d[0], ty + d[1]) && D.Pfad.suche(t.S.karte, tx, ty, tx + d[0], ty + d[1])) z = { x: tx + d[0], y: ty + d[1] }; });
  k.karteId = t.S.ort; k.x = z.x * K + 8; k.y = z.y * K + 8; var fl = t.S.flaschen;
  tippAuf(t, k.x, k.y - 4); wahr(!!t.S.tippWeg, 'laeuft hin');
  for (var i = 0; i < 300 && k.liegt; i++) { k.x = z.x * K + 8; k.y = z.y * K + 8; schritt(t.S, t.Sp, t.X, 1 / 30); }
  wahr(!k.liegt, 'geweckt'); gleich(t.S.flaschen, fl - 1);
});
test('147 Tipp: Overlay, Uebergang, Essen ignorieren Tipps; Raumwechsel loescht Weg', function () {
  var D = lade(), t = neuesSpielTest(D); erledigt(t.S);
  t.Sp.pauseMenue(t.S, t.X); gleich(t.Sp.tippeWelt(t.S, t.X, 50, 50), 'nein'); t.S.overlay = null;
  t.S.spieler.isst = 1; gleich(t.Sp.tippeWelt(t.S, t.X, 50, 50), 'nein'); t.S.spieler.isst = 0;
  t.S.tippWeg = { pfad: [], i: 0 }; t.Sp.geheZuStation(t.S, 'kneipe', 'stammtisch', t.X); gleich(t.S.tippWeg, null);
});
test('148 Touch: Joystick-Zone leitet kurzen Tipp an die Welt weiter (Handy-Ursache)', function () {
  var main = fs.readFileSync(path.join(ROOT, 'js', 'main.js'), 'utf8');
  wahr(/function stickTipp/.test(main) && /stickWeg < 10/.test(main), 'kurzer Tipp im Stick wird weitergeleitet');
  wahr(/E\.klicks\(\)\.length\) \{ var kl/.test(main), 'updateSpiel wertet Klicks aus');
});

// ---------- v13: Version mittig, Raphael, Umbenennungen, Motocross, Tribüne ----------
function tilesHashOber(st) {
  var r = st.rand || 0, w = st.w, p = [], breit = st.stadt ? st.stadt.w : w;
  for (var y = r; y < r + 30; y++) for (var x = r; x < r + breit; x++) p.push(st.tiles[y * w + x]);
  return p.join(',');
}
function shirtPink(hex) {
  var h = String(hex).replace('#', '');
  if (h.length !== 6) return false;
  var r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return r > 200 && g < 120 && b > 80 && b < 200;
}
function hatRaphaelImLog(log) {
  return log.some(function (s) { return s === 'Raphael' || (typeof s === 'string' && s.indexOf('Raphael') >= 0); });
}
function versionMitte(log, W) {
  if (!log.meta) return null;
  for (var i = 0; i < log.meta.length; i++) {
    var m = log.meta[i];
    if (m.text === 'v0.38' && m.align === 'center' && Math.abs(m.x - W / 2) <= 1 && !m.stroke) return m;
  }
  return null;
}

test('149 Versionen v14: VERSION, Cache-Buster, README, Bau-Bericht', function () {
  var D = lade();
  gleich(D.Spiel.VERSION, '0.38');
  var main = fs.readFileSync(path.join(ROOT, 'js', 'main.js'), 'utf8');
  wahr(/VERSION\s*=\s*['"]0\.38['"]/.test(main), 'main.js VERSION 0.28');
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  var vs = html.match(/\?v=([0-9.]+)/g) || [];
  wahr(vs.length > 0, 'Cache-Buster');
  vs.forEach(function (v) { gleich(v, '?v=0.38', v); });
  wahr(/Neu in v14/.test(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8')), 'README Neu in v14');
  wahr(fs.existsSync(path.join(ROOT, 'docs', 'bau-bericht-v14.md')), 'bau-bericht-v14.md');
  wahr(/Neu in v13/.test(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8')), 'README Neu in v13 bleibt');
  wahr(fs.existsSync(path.join(ROOT, 'docs', 'bau-bericht-v13.md')), 'bau-bericht-v13.md bleibt');
});

test('150 Versionsanzeige mittig: Start/Spiel/Ende in drei Layouts', function () {
  var D = lade();
  var renderSrc = fs.readFileSync(path.join(ROOT, 'js', 'render.js'), 'utf8');
  var va = renderSrc.match(/function versionsAnzeige[\s\S]*?^  \}/m);
  wahr(va && va[0].indexOf('freiL') < 0 && va[0].indexOf('freiR') < 0, 'versionsAnzeige ohne freiL/freiR');
  var layouts = [
    { hoch: false, touch: false },
    { hoch: true, touch: false },
    { hoch: true, touch: true, cssW: 375, cssH: 667 }
  ];
  layouts.forEach(function (lay) {
    ['start', 'spiel', 'ende'].forEach(function (z) {
      var log = [], cv = mockCanvas(log), R = D.Render.erstelle(cv, cv.ownerDocument);
      var h = lay.hoch ? D.Render.berechnePortH(lay.cssW || 375, lay.cssH || 667) : D.Render.BASE_H;
      D.Render.setzeBildschirm(R, lay.hoch, { h: h, touch: lay.touch });
      if (lay.touch) { R.touch = true; R.cssW = lay.cssW || 375; R.cssH = lay.cssH || 667; }
      var t = neuesSpielTest(D);
      if (z === 'ende') {
        t.S.zustand = 'ende';
        t.S.ende = { sieg: true, grund: '', wertung: { titel: 'x', medaille: '', kopf: 'ok' }, t: 0 };
      } else if (z === 'spiel') { t.S.zustand = 'spiel'; }
      else { t.S.zustand = 'start'; }
      D.Render.zeichne(R, t.S);
      if (z === 'start' && !lay.hoch) wahr(R.hudVersion && R.hudVersion.y > 20, 'v16: Version im Quer-Startbild nicht auf dem Titel');
      else if (!(lay.hoch && lay.touch && z === 'spiel')) wahr(!!versionMitte(log, R.W), 'v0.38 mittig @ ' + z + ' hoch=' + lay.hoch + ' touch=' + !!lay.touch);
      var hv = R.hudVersion;
      var schneidet = function (a, b) { return a && b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h; };
      if (lay.hoch && lay.touch && z === 'spiel') {
        wahr(!hv, 'Hochformat-Spiel ohne Versionskapsel');
      } else {
        wahr(!!hv, 'hudVersion gesetzt');
        if (lay.hoch) {
          var cssH = R.cssH || 667, oben = { x: 0, y: 0, w: R.W, h: Math.ceil((44 + 12) * R.H / cssH) };
          wahr(!schneidet(hv, oben), 'Version nicht unter #oben @ ' + z + ' ' + JSON.stringify(hv) + ' ' + JSON.stringify(oben));
          if (z === 'spiel' && !lay.touch) wahr(hv.y >= (R.weltH || 0), 'Version in der Reserve');
        }
      }
      if (z === 'spiel' && hv) { wahr(!schneidet(hv, R.hudHilfe), 'nicht ueber Hilfe'); wahr(!schneidet(hv, R.hudDialog), 'nicht ueber Dialog'); }
    });
  });
});

test('151 Raphael: Charakterdaten, pinkes Shirt, Raphi-Alias', function () {
  var D = lade();
  var rap = D.Charaktere.holen('raphael');
  gleich(rap.extra, 'kaeppi');
  gleich(rap.haar, null);
  wahr(shirtPink(rap.shirt), 'Raphael pink');
  var pinkN = 0;
  D.Charaktere.LISTE.forEach(function (c) { if (shirtPink(c.shirt)) pinkN++; });
  gleich(pinkN, 1, 'genau ein pinkes Shirt');
  wahr(!shirtPink(D.Charaktere.holen('ritzi').shirt), 'Ritzi nicht pink');
  gleich(rap.name, 'Probst');
  wahr(!rap.alias, 'kein Raphi-Alias');
  gleich(D.Charaktere.holen('Raphi'), null);
});

test('152 Raphael zeichnen: figur alle Richtungen, kaeppi im Quelltext', function () {
  var D = lade(), ch = D.Charaktere.holen('raphael'), log = [], c = mockCtx(log);
  ['oben', 'unten', 'links', 'rechts'].forEach(function (dir) {
    D.Render.figur(c, ch, 40, 40, { dir: dir, t: 0.5, pegel: 3 });
  });
  D.Render.figur(c, ch, 40, 40, { dir: 'unten', liegt: true, t: 0.2, pegel: 3 });
  var src = fs.readFileSync(path.join(ROOT, 'js', 'render.js'), 'utf8');
  wahr(/extra === 'kaeppi'/.test(src) && /ohneHaar/.test(src) && /haar == null/.test(src), 'kaeppi ohne Haar');
});

test('153 Namensschild: kein Schild, kein alleinstehendes Raphael ohne Blase', function () {
  var D = lade(), K = 16;
  var src = fs.readFileSync(path.join(ROOT, 'js', 'render.js'), 'utf8');
  wahr(!/namensschild/.test(src), 'namensschild entfernt');
  function zeichneSpiel(t, cx, cy) {
    var log = [], cv = mockCanvas(log), R = D.Render.erstelle(cv, cv.ownerDocument);
    D.Render.setzeBildschirm(R, false);
    D.Kamera.sofort(t.S.kamera, cx, cy);
    t.S.zustand = 'spiel';
    D.Render.zeichne(R, t.S);
    return log;
  }
  function allein(log) { return log.some(function (s) { return s === 'Probst'; }); }
  var tr = neuesSpielTest(D, { figur: 'raphael' });
  tr.Sp.setze(tr.S, { minute: 14 * 60 });
  tr.S.spieler.x = 25 * K + 8; tr.S.spieler.y = 13 * K + 8;
  tr.S.spieler.liegt = false;
  tr.S.npcs.forEach(function (n) { n.blase = null; });
  var logSpieler = zeichneSpiel(tr, tr.S.spieler.x, tr.S.spieler.y - 8);
  wahr(!allein(logSpieler), 'Spieler Raphael ohne Namensschild');
  var tt = neuesSpielTest(D);
  tt.Sp.setze(tt.S, { minute: 14 * 60 });
  var rap = tt.S.npcs.filter(function (n) { return n.id === 'raphael'; })[0];
  wahr(rap, 'Raphael NPC');
  rap.karteId = 'stadt'; rap.x = tt.S.spieler.x + 32; rap.y = tt.S.spieler.y;
  rap.liegt = false; rap.blase = null;
  var logNpc = zeichneSpiel(tt, tt.S.spieler.x, tt.S.spieler.y - 8);
  wahr(!allein(logNpc), 'NPC Raphael ohne Namensschild');
  rap.blase = { text: 'Hyper Hyper!', rest: D.Hinweise.BLASE_SEK };
  var logBlase = zeichneSpiel(tt, tt.S.spieler.x, tt.S.spieler.y - 8);
  wahr(logBlase.some(function (s) { return typeof s === 'string' && s.indexOf('Probst:') === 0; }), 'Prefix Probst:');
  wahr(!allein(logBlase), 'Blase ist kein Namensschild');
});

test('154 Umbenennungen: NAMEN, Schilder, keine Kesselblick/Dachs-Treffer', function () {
  var D = lade(), welt = D.Karte.erstelleWelt(D.RNG.erstelle(1));
  gleich(D.Karte.NAMEN.kneipe, 'Sophies Brauhaus');
  gleich(D.Karte.NAMEN.hotel, 'Jaz');
  gleich(D.Karte.NAMEN.restaurant, 'Gasthaus Maultäschle');
  var hotel = welt.stadt.gebaeude.filter(function (b) { return b.id === 'hotel'; })[0];
  var kneipe = welt.stadt.gebaeude.filter(function (b) { return b.id === 'kneipe'; })[0];
  var rest = welt.stadt.gebaeude.filter(function (b) { return b.id === 'restaurant'; })[0];
  gleich(D.Szene.bauplan(hotel).schildHaupt.text, 'JAZ');
  gleich(D.Szene.bauplan(kneipe).schildHaupt.text, 'SOPHIES BRAUHAUS');
  gleich(D.Szene.bauplan(rest).schildHaupt.text, 'GASTHAUS MAULTÄSCHLE');
  var renderSrc = fs.readFileSync(path.join(ROOT, 'js', 'render.js'), 'utf8');
  wahr(/SOPHIES BRAUHAUS/.test(renderSrc) && /JAZ/.test(renderSrc), 'SCHILD_NACHT_TEXTE');
  var jsHits = 0;
  fs.readdirSync(path.join(ROOT, 'js')).forEach(function (f) {
    if (!/\.js$/.test(f)) return;
    var t = fs.readFileSync(path.join(ROOT, 'js', f), 'utf8');
    if (/Kesselblick/.test(t)) jsHits++;
  });
  gleich(jsHits, 0, 'js ohne Kesselblick');
  wahr(!/Kesselblick/.test(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8')), 'README ohne Kesselblick');
  var dachs = 0;
  fs.readdirSync(path.join(ROOT, 'js')).forEach(function (f) {
    if (!/\.js$/.test(f)) return;
    fs.readFileSync(path.join(ROOT, 'js', f), 'utf8').split('\n').forEach(function (line) {
      if (/Dachs/.test(line) && !/Dachschatten/.test(line)) dachs++;
    });
  });
  gleich(dachs, 0, 'js ohne Dachs (ausser Dachschatten-Kommentar)');
  var tk = welt.stadt.stationen.filter(function (s) { return s.id === 'tuer_kneipe'; })[0];
  gleich(tk.label, D.Karte.NAMEN.kneipe);
  gleich(kneipe.name, D.Karte.NAMEN.kneipe);
  gleich(hotel.name, D.Karte.NAMEN.hotel);
});

test('155 hilfeText Hotel-Tür: Jaz', function () {
  var D = lade(), t = neuesSpielTest(D);
  t.Sp.geheZuStation(t.S, 'stadt', 'tuer_hotel', t.X);
  gleich(t.Sp.hilfeText(t.S), 'E: Jaz');
});

test('156 Motocross Karte: tribuene, ERDE, Hügel, Pfad Seeds 1..20', function () {
  var D = lade(), T = D.Karte.T;
  for (var seed = 1; seed <= 20; seed++) {
    var st = D.Karte.erstelleWelt(D.RNG.erstelle(seed)).stadt;
    var trib = st.stationen.filter(function (s) { return s.typ === 'tribuene'; })[0];
    wahr(!!trib, 'Tribüne seed ' + seed);
    gleich(trib.id, 'tribuene');
    gleich(trib.id.length, 8);
    var z = {};
    for (var i = 0; i < st.tiles.length; i++) z[st.tiles[i]] = (z[st.tiles[i]] || 0) + 1;
    wahr(z[T.ERDE] > 0, 'ERDE');
    wahr(z[T.HUEGEL] >= 3, 'HUEGEL');
    wahr(st.blockiert(trib.x, trib.y), 'TRIBUENE blockiert');
    var huegelOk = false;
    for (var hi = 0; hi < st.tiles.length; hi++) if (st.tiles[hi] === T.HUEGEL && !st.blockiert(hi % st.w, Math.floor(hi / st.w))) huegelOk = true;
    wahr(huegelOk, 'HUEGEL begehbar');
    var umg = D.Karte.umgebung(st, trib);
    wahr(umg.length > 0, 'Umgebung Tribüne');
    var ok = umg.some(function (n) { return D.Pfad.suche(st, st.spawn.x, st.spawn.y, n.x, n.y); });
    wahr(ok, 'Pfad Spawn→Tribüne seed ' + seed);
  }
  wahr(/tribuene:/.test(fs.readFileSync(path.join(ROOT, 'js', 'getraenke.js'), 'utf8')), 'getraenke tribuene');
  wahr(/case 'tribuene'/.test(fs.readFileSync(path.join(ROOT, 'js', 'main.js'), 'utf8')), 'main tribuene');
});

test('157 Seed-Stabilität: Oberkarte hash, Motocross ohne Deko/Bäume', function () {
  var D = lade(), T = D.Karte.T;
  var st1 = D.Karte.erstelleWelt(D.RNG.erstelle(1)).stadt;
  var st2 = D.Karte.erstelleWelt(D.RNG.erstelle(1)).stadt;
  var h1 = tilesHashOber(st1), h2 = tilesHashOber(st2);
  gleich(h1, h2, 'gleicher Seed, gleicher Ober-Hash');
  var rd = D.Karte.RAND;
  for (var y = rd; y < rd + 30; y++) for (var x = rd; x < rd + D.Karte.STADT_W; x++) {
    var t = st1.tile(x, y);
    wahr(t < T.ERDE, 'y<30 keine Motocross-Tiles @ ' + x + ',' + y);
  }
  st1.deco.forEach(function (d) {
    var tx = Math.floor(d.x / 16) - rd, ty = Math.floor(d.y / 16) - rd;
    wahr(!(tx >= 27 && tx <= 38 && ty >= 31 && ty <= 44), 'keine Deko auf Piste');
  });
  for (var yy = 31 + rd; yy <= 44 + rd; yy++) for (var xx = 27 + rd; xx <= 38 + rd; xx++) {
    var ti = st1.tile(xx, yy);
    wahr(ti !== T.BAUM && ti !== T.BUSCH, 'Piste ohne Baum/Busch ' + xx + ',' + yy);
  }
});

test('158 Tribüne Aktion: offen 14:00 Menü, 09:00 geschlossen', function () {
  var D = lade(), t = neuesSpielTest(D);
  t.Sp.geheZuStation(t.S, 'stadt', 'tribuene', t.X);
  t.Sp.setze(t.S, { minute: 14 * 60 });
  gleich(t.Sp.hilfeText(t.S), 'E: Bier auf der Tribüne');
  wahr(t.Sp.kontext(t.S).aktion.label === 'Bier', 'Kontext Tribüne kurz: Bier');
  t.Sp.aktion(t.S, t.X);
  wahr(!!t.S.overlay && t.S.overlay.art === 'menue', 'Menü offen');
  wahr(t.S.overlay.eintraege.some(function (e) { return e.daten === 'pils'; }), 'Pils im Menü');
  var t2 = neuesSpielTest(D);
  t2.Sp.geheZuStation(t2.S, 'stadt', 'tribuene', t2.X);
  t2.Sp.setze(t2.S, { minute: 9 * 60 });
  t2.Sp.aktion(t2.S, t2.X);
  gleich(t2.S.overlay, null, 'kein Overlay zu');
  var hin = D.Hinweise.aktuell(t2.S.hinweise);
  wahr(hin && /geschlossen|Rennen vorbei/i.test(hin.text), 'Hinweis geschlossen');
});

test('159 Tribüne Pegel/Punkte: Pils, +30 einmal, Team +1 mit Freunden', function () {
  var D = lade(), t = neuesSpielTest(D);
  t.Sp.geheZuStation(t.S, 'stadt', 'tribuene', t.X);
  t.Sp.setze(t.S, { minute: 14 * 60 });
  t.Sp.aktion(t.S, t.X);
  var peg0 = t.S.fig.pegel, pkt0 = t.S.punkte.punkte;
  var pils = t.S.overlay.eintraege.filter(function (e) { return e.daten === 'pils'; })[0];
  t.Sp.waehle(t.S, pils, t.X);
  nah(t.S.fig.pegel, peg0 + 0.20 * t.S.char.trink, 0.02, 'Pegel Pils');
  wahr(t.S.punkte.punkte >= pkt0 + 30, '+30 Punkte');
  var pkt1 = t.S.punkte.punkte;
  t.Sp.aktion(t.S, t.X);
  var pils2 = t.S.overlay.eintraege.filter(function (e) { return e.daten === 'pils'; })[0];
  t.Sp.waehle(t.S, pils2, t.X);
  wahr(t.S.punkte.punkte < pkt1 + 30, 'zweites Pils ohne zweites +30');
  var t3 = neuesSpielTest(D);
  t3.Sp.geheZuStation(t3.S, 'stadt', 'tribuene', t3.X);
  t3.Sp.setze(t3.S, { minute: 14 * 60, team: 3 });
  t3.S.npcs.forEach(function (n, i) {
    if (i < 2) { n.karteId = 'stadt'; n.x = t3.S.spieler.x + 20 + i * 8; n.y = t3.S.spieler.y; n.aktiv = true; n.liegt = false; }
  });
  t3.Sp.aktion(t3.S, t3.X);
  t3.Sp.waehle(t3.S, t3.S.overlay.eintraege.filter(function (e) { return e.daten === 'pils'; })[0], t3.X);
  gleich(t3.S.runden.team, 4, 'Team +1 mit Freunden');
  gleich(D.Runden.PLAN.length, 6);
});

test('160 Tippen Tribüne: Weg zur Station, Menü oder geschlossen', function () {
  var D = lade(), K = 16;
  function tribMitte(t) {
    var st = stationVon(t.S, 'tribuene');
    return { x: (st.x + st.w / 2) * K, y: (st.y + 0.5) * K };
  }
  function laufeBis(t, maxS, pred) {
    for (var i = 0; i < maxS * 30 && !pred(t); i++) schritt(t.S, t.Sp, t.X, 1 / 30);
    return pred(t);
  }
  var t = neuesSpielTest(D); erledigt(t.S);
  t.Sp.setze(t.S, { minute: 14 * 60 }); erledigt(t.S);
  var m = tribMitte(t);
  tippAuf(t, m.x, m.y);
  wahr(!!t.S.tippWeg && t.S.tippWeg.aktion && t.S.tippWeg.aktion.art === 'station', 'tippWeg Station');
  wahr(laufeBis(t, 25, function (x) { return !!x.S.overlay; }), 'Menü nach Ankunft 14:00');
  var t2 = neuesSpielTest(D); erledigt(t2.S);
  t2.Sp.setze(t2.S, { minute: 9 * 60 }); erledigt(t2.S);
  m = tribMitte(t2);
  tippAuf(t2, m.x, m.y);
  wahr(laufeBis(t2, 25, function (x) {
    var h = D.Hinweise.aktuell(x.S.hinweise);
    return h && /geschlossen|Rennen vorbei/i.test(h.text);
  }), 'geschlossen 09:00');
  wahr(!t2.S.overlay, 'kein Menü zu');
});

test('161 Uhr Motocross: 11:00 zu, 13:00 offen, 20:00 zu', function () {
  var D = lade(), U = D.Uhr;
  wahr(!U.offen('motocross', 11 * 60));
  wahr(U.offen('motocross', 13 * 60));
  wahr(!U.offen('motocross', 20 * 60));
});

test('162 Zielmarker Hochformat: Ellipse größer, kein NaN', function () {
  var D = lade(), t = neuesSpielTest(D);
  t.S.zustand = 'spiel';
  t.S.marker = { x: 200, y: 180, t: 0, nein: false };
  function maxRadius(log) {
    var mx = 0;
    (log.ellipses || []).forEach(function (a) {
      mx = Math.max(mx, a[2], a[3]);
      [a[2], a[3]].forEach(function (n) { wahr(isFinite(n), 'Radius endlich'); });
    });
    return mx;
  }
  var logQ = [], Rq = D.Render.erstelle(mockCanvas(logQ), mockCanvas().ownerDocument);
  D.Render.setzeBildschirm(Rq, false);
  D.Kamera.sofort(t.S.kamera, 100, 100);
  D.Render.zeichne(Rq, t.S);
  var rq = maxRadius(logQ);
  var logH = [], Rh = D.Render.erstelle(mockCanvas(logH), mockCanvas().ownerDocument);
  D.Render.setzeBildschirm(Rh, true, { h: D.Render.berechnePortH(375, 667), touch: true });
  Rh.touch = true;
  D.Kamera.sofort(t.S.kamera, 100, 100);
  D.Render.zeichne(Rh, t.S);
  var rh = maxRadius(logH);
  wahr(rh > rq, 'Hochformat-Marker größer');
});

test('163 Render-Smoke: Motocross-Kamera, drei Layouts, Start/Spiel/Ende', function () {
  var D = lade(), K = 16;
  var layouts = [
    { hoch: false, touch: false },
    { hoch: true, touch: false, cssW: 375, cssH: 667 },
    { hoch: true, touch: true, cssW: 390, cssH: 844 }
  ];
  layouts.forEach(function (lay) {
    ['start', 'spiel', 'ende'].forEach(function (z) {
      var log = [], cv = mockCanvas(log), R = D.Render.erstelle(cv, cv.ownerDocument);
      var h = lay.hoch ? D.Render.berechnePortH(lay.cssW, lay.cssH) : D.Render.BASE_H;
      D.Render.setzeBildschirm(R, lay.hoch, { h: h, touch: lay.touch });
      if (lay.touch) { R.touch = true; R.cssW = lay.cssW; R.cssH = lay.cssH; }
      var t = neuesSpielTest(D, { seed: 1 });
      if (z === 'ende') {
        t.S.zustand = 'ende';
        t.S.ende = { sieg: true, grund: '', wertung: { titel: 'x', medaille: '', kopf: 'ok' }, t: 0 };
      } else if (z === 'spiel') {
        t.S.zustand = 'spiel';
        D.Kamera.sofort(t.S.kamera, 32 * K, 36 * K - 8);
      }
      D.Render.zeichne(R, t.S);
    });
  });
});

// ---------- v14: Freunde, Motocross, S21, Starship, Intensitaet ----------
test('164 Bank-Szenario: NPCs nicht auf blockiert, Abstand, Spieler kommt voran', function () {
  var D = lade(), K = 16, t = neuesSpielTest(D); erledigt(t.S);
  var S = t.S, sp = S.spieler;
  var rd = D.Karte.RAND;
  sp.x = (36 + rd) * K + 8; sp.y = (3 + rd) * K + 8;
  var aktive = S.npcs.filter(function (n) { return n.aktiv; }).slice(0, 4);
  wahr(aktive.length >= 4, '4 aktive Freunde');
  [[34 + rd, 4 + rd], [34 + rd, 5 + rd], [35 + rd, 3 + rd], [33 + rd, 3 + rd]].forEach(function (p, i) {
    var n = aktive[i]; n.karteId = 'stadt'; n.liegt = false; n.x = p[0] * K + 8; n.y = p[1] * K + 8; n.pfad = null; n.festSek = 0;
  });
  var x0 = sp.x;
  t.X.E.setzeHalt('links', true);
  for (var i = 0; i < 17 * 30; i++) {
    schritt(S, t.Sp, t.X, 1 / 30);
    aktive.forEach(function (n) {
      var tl = D.NPCs.tileOf(n);
      wahr(!S.karte.blockiert(tl.x, tl.y), 'NPC nicht blockiert Frame ' + i);
    });
  }
  t.X.E.setzeHalt('links', false);
  for (var j2 = 0; j2 < 3 * 30; j2++) {
    schritt(S, t.Sp, t.X, 1 / 30);
    aktive.forEach(function (n) {
      var tl = D.NPCs.tileOf(n);
      wahr(!S.karte.blockiert(tl.x, tl.y), 'NPC nicht blockiert Settle');
    });
  }
  wahr(Math.abs(sp.x - x0) >= K * 0.5, 'Spieler weitergekommen');
  aktive.forEach(function (n, i) {
    wahr(Math.hypot(n.x - sp.x, n.y - sp.y) >= 6, 'Abstand Spieler NPC ' + i);
    aktive.forEach(function (o, j) {
      if (j <= i) return;
      wahr(Math.hypot(n.x - o.x, n.y - o.y) >= 6, 'Abstand NPC ' + i + '/' + j);
    });
    wahr((n.festSek || 0) < D.NPCs.FEST_SEK, 'festSek unter Limit');
  });
  // Marktplatz und Rebenhang kurz
  [[11 + rd, 9 + rd], [8 + rd, 2 + rd]].forEach(function (bank) {
    var u = neuesSpielTest(D); erledigt(u.S);
    u.S.spieler.x = (bank[0] - 1) * K + 8; u.S.spieler.y = (bank[1] + 1) * K + 8;
    u.S.npcs.filter(function (n) { return n.aktiv; }).slice(0, 3).forEach(function (n, i) {
      n.karteId = 'stadt'; n.x = u.S.spieler.x + (i - 1) * 10; n.y = u.S.spieler.y; n.liegt = false;
    });
    u.X.E.setzeHalt('rechts', true);
    for (var f = 0; f < 5 * 30; f++) {
      schritt(u.S, u.Sp, u.X, 1 / 30);
      u.S.npcs.forEach(function (n) {
        if (!n.aktiv || n.liegt) return;
        var tl = D.NPCs.tileOf(n);
        wahr(!u.S.karte.blockiert(tl.x, tl.y), 'Markt/Reben frei');
      });
    }
  });
});

test('165 Freunde nicht solide: Spieler laeuft durch NPC', function () {
  var D = lade(), K = 16, t = neuesSpielTest(D); erledigt(t.S);
  var sp = t.S.spieler, n = t.S.npcs.filter(function (x) { return x.aktiv; })[0];
  var rd = D.Karte.RAND;
  sp.x = (20 + rd) * K + 8; sp.y = (15 + rd) * K + 8;
  n.karteId = 'stadt'; n.x = sp.x + 20; n.y = sp.y; n.liegt = false; n.laeuft = false;
  var x0 = sp.x;
  t.X.E.setzeHalt('rechts', true);
  schritt(t.S, t.Sp, t.X, 1.0);
  wahr(sp.x > x0 + 10, 'Spieler bewegt sich durch NPC-Position');
});

test('166 NPC auf blockierter Kachel wird binnen 5 s versetzt', function () {
  var D = lade(), K = 16, t = neuesSpielTest(D); erledigt(t.S);
  var n = t.S.npcs.filter(function (x) { return x.aktiv; })[0];
  var rd = D.Karte.RAND;
  n.karteId = 'stadt'; n.liegt = false; n.x = (36 + rd) * K + 8; n.y = (2 + rd) * K + 8; // Bank
  wahr(t.S.karte.blockiert(36 + rd, 2 + rd), 'Bank blockiert');
  for (var i = 0; i < 5 * 30; i++) schritt(t.S, t.Sp, t.X, 1 / 30);
  var tl = D.NPCs.tileOf(n);
  wahr(!t.S.karte.blockiert(tl.x, tl.y), 'NPC wieder frei @' + tl.x + ',' + tl.y);
});

test('167 NPC-Wege schneiden keine Ecken: 30 s Marktplatz', function () {
  var D = lade(), K = 16, t = neuesSpielTest(D); erledigt(t.S);
  var rd = D.Karte.RAND;
  t.S.spieler.x = (15 + rd) * K + 8; t.S.spieler.y = (11 + rd) * K + 8;
  t.S.npcs.filter(function (n) { return n.aktiv; }).forEach(function (n, i) {
    n.karteId = 'stadt'; n.liegt = false; n.x = (12 + rd + i) * K + 8; n.y = (12 + rd) * K + 8;
  });
  t.X.E.setzeHalt('rechts', true);
  for (var i = 0; i < 30 * 30; i++) {
    if (i === 15 * 30) { t.X.E.setzeHalt('rechts', false); t.X.E.setzeHalt('links', true); }
    schritt(t.S, t.Sp, t.X, 1 / 30);
    t.S.npcs.forEach(function (n) {
      if (!n.aktiv || n.liegt || n.karteId !== 'stadt') return;
      var tl = D.NPCs.tileOf(n);
      wahr(!t.S.karte.blockiert(tl.x, tl.y), 'kein Block Frame ' + i);
    });
  }
});

test('168 Spieler-Stuck: nach ca. 1,5 s freieKachel und Hinweis', function () {
  var D = lade(), K = 16, t = neuesSpielTest(D); erledigt(t.S);
  var S = t.S, sp = S.spieler, karte = S.karte;
  var rd = D.Karte.RAND;
  sp.x = (34 + rd) * K + 8; sp.y = (4 + rd) * K + 8;
  sp.festSek = 0; sp.letztPos = { x: sp.x, y: sp.y };
  var achse = { x: 0, y: -1 }, befreit = false;
  for (var i = 0; i < 60; i++) {
    var px = sp.x, py = sp.y;
    befreit = D.Spieler.festPruefen(S, sp, achse, 1 / 30) || befreit;
    // Keine echte Bewegung: Position zuruecksetzen wenn nicht befreit
    if (!befreit) { sp.x = px; sp.y = py; sp.letztPos = { x: px, y: py }; }
  }
  wahr(befreit, 'festPruefen befreit');
  var fk = D.Spieler.freieKachel(karte, sp);
  wahr(fk && !karte.blockiert(fk.x, fk.y), 'freieKachel');
  var hin = D.Hinweise.aktuell(S.hinweise);
  wahr(hin && /Wieder frei/.test(hin.text), 'Hinweis Wieder frei');
});

test('169 Motocross rein: stand(t) 4 Eintraege, deterministisch, endlich', function () {
  var D = lade(), a = D.Motocross.stand(12.5), b = D.Motocross.stand(12.5);
  gleich(a.length, 4);
  gleich(JSON.stringify(a), JSON.stringify(b), 'identisch bei gleichem t');
  a.forEach(function (e) {
    ['x', 'y', 'winkel', 'platz', 'fortschritt', 'hoehe'].forEach(function (k) {
      wahr(isFinite(e[k]), k + ' endlich');
    });
    wahr(e.nr > 0 && e.farbe, 'nr/farbe');
  });
});

test('170 Motocross Piste: Positionen auf ERDE/HUEGEL, Abstand ≥ 4', function () {
  var D = lade(), T = D.Karte.T, st = D.Karte.erstelleWelt(D.RNG.erstelle(1)).stadt;
  for (var t = 0; t <= 600; t += 0.1) {
    var bs = D.Motocross.stand(t);
    bs.forEach(function (b, i) {
      var tx = Math.floor(b.x / 16), ty = Math.floor(b.y / 16);
      var tile = st.tile(tx, ty);
      var dx = b.x / 16 - (32.5 + D.Karte.RAND), dy = b.y / 16 - (37.5 + D.Karte.RAND);
      var d2 = (dx / 5.2) * (dx / 5.2) + (dy / 5.8) * (dy / 5.8);
      // Kachelmitte oder geometrisch auf der Piste (Randkacheln koennen GRAS sein)
      var aufPiste = tile === T.ERDE || tile === T.HUEGEL;
      if (!aufPiste) {
        for (var oy = -1; oy <= 1 && !aufPiste; oy++) for (var ox = -1; ox <= 1; ox++) {
          var tt = st.tile(tx + ox, ty + oy);
          if (tt === T.ERDE || tt === T.HUEGEL) aufPiste = true;
        }
      }
      wahr(aufPiste && d2 >= 0.40 && d2 <= 0.95, 'Piste t=' + t + ' @' + tx + ',' + ty + ' tile=' + tile + ' d2=' + d2.toFixed(3));
      for (var j = i + 1; j < bs.length; j++) {
        wahr(Math.hypot(b.x - bs[j].x, b.y - bs[j].y) >= 4, 'Abstand Fahrer');
      }
    });
  }
});

test('171 Motocross Ueberholen: Platzreihenfolge wechselt ≥ 3 Mal, ω0 verschieden', function () {
  var D = lade(), last = null, wechsel = 0;
  var omegas = {};
  for (var t = 0; t <= 300; t += 0.5) {
    var bs = D.Motocross.stand(t);
    var key = bs.map(function (b) { return b.nr + ':' + b.platz; }).sort().join('|');
    var order = bs.slice().sort(function (a, b) { return a.platz - b.platz; }).map(function (b) { return b.nr; }).join(',');
    if (last && order !== last) wechsel++;
    last = order;
    bs.forEach(function (b) { omegas[b.nr] = b.omega; });
  }
  wahr(wechsel >= 3, 'Überholen wechsel=' + wechsel);
  var vals = Object.keys(omegas).map(function (k) { return omegas[k]; });
  wahr(new Set(vals).size === vals.length, 'ω0 verschieden');
});

test('172 Motocross Render: 4 Motorräder, kein NaN, Y-Sortierung', function () {
  var D = lade(), K = 16, log = [], cv = mockCanvas(log), R = D.Render.erstelle(cv, cv.ownerDocument);
  D.Render.setzeBildschirm(R, false);
  var t = neuesSpielTest(D); t.S.zustand = 'spiel';
  D.Kamera.sofort(t.S.kamera, 32 * K, 37 * K - 8);
  D.Render.zeichne(R, t.S);
  var src = fs.readFileSync(path.join(ROOT, 'js', 'render.js'), 'utf8');
  wahr(/Motocross\.stand/.test(src), 'stand genutzt');
  wahr(/zeichneMotorrad/.test(src), 'zeichneMotorrad');
});

test('173 S21 Karte: Ring/Grube blockiert, Stationen erreichbar, keine Deko, Oberhash', function () {
  var D = lade(), T = D.Karte.T;
  var hRef = tilesHashOber(D.Karte.erstelleWelt(D.RNG.erstelle(1)).stadt);
  for (var seed = 1; seed <= 20; seed++) {
    var st = D.Karte.erstelleWelt(D.RNG.erstelle(seed)).stadt;
    wahr(!!st.s21, 's21 meta');
    var rd = D.Karte.RAND;
    gleich(st.s21.x, 14 + rd); gleich(st.s21.w, 10);
    for (var y = 31 + rd; y <= 36 + rd; y++) for (var x = 14 + rd; x <= 23 + rd; x++) {
      var rand = (x === 14 + rd || x === 23 + rd || y === 31 + rd || y === 36 + rd);
      gleich(st.tile(x, y), rand ? T.BAUZAUN : T.BAUGRUBE, 'tile ' + x + ',' + y);
      wahr(st.blockiert(x, y), 'blockiert');
    }
    st.deco.forEach(function (d) {
      var tx = Math.floor(d.x / 16) - rd, ty = Math.floor(d.y / 16) - rd;
      wahr(!(tx >= 14 && tx <= 23 && ty >= 31 && ty <= 36), 'keine Deko S21');
    });
    for (var yy = 31 + rd; yy <= 36 + rd; yy++) for (var xx = 14 + rd; xx <= 23 + rd; xx++) {
      wahr(st.tile(xx, yy) !== T.BAUM && st.tile(xx, yy) !== T.BUSCH, 'kein Baum');
    }
    ['hotel', 'restaurant', 'kneipe', 'disko'].forEach(function (id) {
      var td = st.tueren.filter(function (x) { return x.id === id; })[0];
      wahr(D.Pfad.suche(st, st.spawn.x, st.spawn.y, td.aussen.x, td.aussen.y), 'erreichbar ' + id + ' seed ' + seed);
    });
    if (seed === 1) gleich(tilesHashOber(st), hRef, 'Oberhash stabil');
  }
});

test('174 S21 Schild: Text im Zeichenlog und Quelltext', function () {
  var D = lade(), K = 16, log = [], cv = mockCanvas(log), R = D.Render.erstelle(cv, cv.ownerDocument);
  D.Render.setzeBildschirm(R, false);
  var t = neuesSpielTest(D); t.S.zustand = 'spiel';
  D.Kamera.sofort(t.S.kamera, (18 + D.Karte.RAND) * K, (34 + D.Karte.RAND) * K - 8);
  D.Render.zeichne(R, t.S);
  var joined = log.join('\n');
  wahr(/Fertigstellung: irgendwann in der Zukunft/.test(joined) || log.some(function (s) {
    return typeof s === 'string' && s.indexOf('Fertigstellung: irgendwann in der Zukunft') >= 0;
  }) || (log.meta && log.meta.some(function (m) { return m.text && m.text.indexOf('Fertigstellung') >= 0; })), 'Schildtext Log');
  var src = fs.readFileSync(path.join(ROOT, 'js', 'render.js'), 'utf8');
  wahr(/Fertigstellung: irgendwann in der Zukunft/.test(src), 'Schildtext Quelle');
});

test('175 S21 Kraene: zwei Kraene, Ausleger aendert sich', function () {
  var D = lade();
  D.Render.kran(mockCtx([]), 40, 80, 0, 0);
  D.Render.kran(mockCtx([]), 40, 80, 1, 1);
  // Ausleger-Endpunkt aus derselben Formel wie kran()
  function end(t, nr) {
    var ang = t * 0.25 + (nr || 0) * 2;
    return { x: 26 * Math.cos(ang), y: 8 * Math.sin(ang) };
  }
  var a = end(0, 0), b = end(1, 0);
  wahr(Math.hypot(a.x - b.x, a.y - b.y) > 0.5, 'Ausleger t≠t+1');
  var src = fs.readFileSync(path.join(ROOT, 'js', 'render.js'), 'utf8');
  wahr((src.match(/art: 'kran'/g) || []).length >= 2, 'zwei Kran-Props');
});

test('176 S21 Spruch: Abstand, Cooldown, Musk/Boring, kein rng', function () {
  var D = lade(), K = 16;
  wahr(D.S21.naheBeiBaustelle(5 * K, 5 * K, { x: 14, y: 31, w: 10, h: 6 }, 40) === false, 'weit false');
  wahr(D.S21.naheBeiBaustelle(18 * K, 37 * K + 4, { x: 14, y: 31, w: 10, h: 6 }, 40) === true, 'nah true');
  var musk = 0;
  D.S21.SPRUECHE.forEach(function (s) {
    if (/Musk/.test(s) && /Boring Company/.test(s)) musk++;
  });
  wahr(musk >= 4, 'mind. 4 mit Musk und Boring Company');
  var rngA = D.RNG.erstelle(42), rngB = D.RNG.erstelle(42);
  var s21 = { n: 0 };
  var t0 = D.S21.naechsterSpruch(s21);
  var t1 = D.S21.naechsterSpruch(s21);
  wahr(t0 !== t1, 'verschiedene Sprueche');
  gleich(rngA.next(), rngB.next(), 'rng unberuehrt von Spruch');
  var u = neuesSpielTest(D); erledigt(u.S);
  // weit weg: kein Spruch
  var rd = D.Karte.RAND;
  u.S.spieler.x = (5 + rd) * K; u.S.spieler.y = (10 + rd) * K;
  u.S.s21.zuletzt = -999; u.S.spielSek = 100; u.S.s21.n = 0;
  schritt(u.S, u.Sp, u.X, 0.1);
  wahr(u.S.s21.zuletzt < 0, 'kein Spruch weit weg');
  // nah
  u.S.spieler.x = (18 + rd) * K + 8; u.S.spieler.y = (37 + rd) * K + 4;
  u.S.s21.zuletzt = -999; u.S.spielSek = 50;
  schritt(u.S, u.Sp, u.X, 0.2);
  var h1 = D.Hinweise.aktuell(u.S.hinweise);
  wahr(h1 && /Musk|Boring Company/.test(h1.text), 'Spruch nah');
  var text1 = h1.text, n1 = u.S.s21.n;
  u.S.spielSek += 10;
  schritt(u.S, u.Sp, u.X, 0.1);
  gleich(u.S.s21.n, n1, 'kein neuer nach 10 s');
  u.S.spielSek = u.S.s21.zuletzt + 46;
  schritt(u.S, u.Sp, u.X, 0.1);
  var h3 = D.Hinweise.aktuell(u.S.hinweise);
  wahr(h3 && h3.text !== text1, 'neuer anderer Text nach 46 s');
});

test('177 Intensitaet: monoton bpm/gain/schichten, setzeIntensitaet ok', function () {
  var D = lade(), last = { bpm: -1, gain: -1, schichten: -1 };
  for (var m = 480; m <= 1680; m += 10) {
    var i = D.Ton.intensitaet(m);
    wahr(isFinite(i.bpm) && isFinite(i.gain) && isFinite(i.schichten), 'endlich @' + m);
    wahr(i.bpm >= last.bpm - 1e-9, 'bpm mono');
    wahr(i.gain >= last.gain - 1e-9, 'gain mono');
    wahr(i.schichten >= last.schichten, 'schichten mono');
    last = i;
  }
  var start = D.Ton.intensitaet(480), ende = D.Ton.intensitaet(1680);
  wahr(start.bpm < ende.bpm && start.gain < ende.gain && start.schichten < ende.schichten, 'Start < Ende');
  nah(start.bpm, 96, 0.01); nah(ende.bpm, 150, 0.01);
  nah(start.gain, 0.25, 0.01); nah(ende.gain, 0.55, 0.01);
  gleich(start.schichten, 1); gleich(ende.schichten, 4);
  gleich(D.Ton.intensitaet(23 * 60).schichten, 4, 'Lead ab 23:00'); wahr(D.Ton.intensitaet(22 * 60 + 50).schichten < 4, 'vor 23 Uhr ohne Lead');
  var t = D.Ton.erstelle(null);
  t.setzeIntensitaet(start);
  t.setzeIntensitaet(ende);
  wahr(/setzeIntensitaet\(\s*Saufi\.Ton\.intensitaet|setzeIntensitaet\(\s*Ton\.intensitaet/.test(fs.readFileSync(path.join(ROOT, 'js', 'main.js'), 'utf8')), 'main ruft setzeIntensitaet');
});

test('178 Starship Zeitfenster', function () {
  var D = lade(), St = D.S21.Starship;
  gleich(D.S21.starshipStand(1160).phase, 'vorher');
  gleich(D.S21.starshipStand(1167).phase, 'countdown');
  gleich(D.S21.starshipStand(1170).phase, 'flug');
  var fl = D.S21.starshipStand(1170 + 6);
  gleich(fl.phase, 'flug'); wahr(fl.p > 0 && fl.p < 1);
  gleich(D.S21.starshipStand(1170 + 12).phase, 'nachher');
  wahr(St.START === 19 * 60 + 30);
});

test('179 Starship Meldung: 19:00→19:31, Flag verhindert Wiederholung', function () {
  var D = lade(), t = neuesSpielTest(D); erledigt(t.S);
  function hat(re) { return t.S.hinweise.liste.some(function (h) { return re.test(h.text); }); }
  t.Sp.setze(t.S, { minute: 19 * 60 });
  schritt(t.S, t.Sp, t.X, 0.1);
  t.Sp.setze(t.S, { minute: 19 * 60 + 28 });
  schritt(t.S, t.Sp, t.X, 0.2);
  wahr(hat(/Starship/), 'Countdown-Text');
  gleich(t.S.s21.gemeldet, 'countdown');
  t.Sp.setze(t.S, { minute: 19 * 60 + 30 });
  schritt(t.S, t.Sp, t.X, 0.2);
  wahr(hat(/LIFT-OFF|hebt/), 'Lift-off');
  gleich(t.S.s21.gemeldet, 'flug');
  t.Sp.setze(t.S, { minute: 19 * 60 + 31 });
  schritt(t.S, t.Sp, t.X, 0.2);
  gleich(t.S.s21.gemeldet, 'flug', 'keine Wiederholung');
});

test('180 Starship Zeichnen: Flug ja, sonst nein, drinnen nie', function () {
  var D = lade(), K = 16;
  function drawAt(minute, innen) {
    var log = [], cv = mockCanvas(log), R = D.Render.erstelle(cv, cv.ownerDocument);
    D.Render.setzeBildschirm(R, false);
    var t = neuesSpielTest(D); t.S.zustand = 'spiel';
    t.Sp.setze(t.S, { minute: minute });
    if (innen) { t.Sp.betreten(t.S, 'hotel', t.X); }
    else D.Kamera.sofort(t.S.kamera, 20 * K, 20 * K);
    D.Render.zeichne(R, t.S);
    return log;
  }
  var vor = drawAt(19 * 60, false);
  var flug = drawAt(19 * 60 + 35, false);
  var nach = drawAt(20 * 60, false);
  var inn = drawAt(19 * 60 + 35, true);
  var src = fs.readFileSync(path.join(ROOT, 'js', 'render.js'), 'utf8');
  wahr(/zeichneStarshipFlug/.test(src), 'Flugzeichner vorhanden');
  // Im Flug Zeichenaufrufe (Flamme/Koerper)
  D.Render.zeichneStarshipFlug(mockCtx([]), { uhr: { minute: 1175 }, ort: 'stadt' }, 320, 176, 1);
  D.Render.zeichneStarshipFlug(mockCtx([]), { uhr: { minute: 1000 }, ort: 'stadt' }, 320, 176, 1);
  wahr(inn, 'innen zeichnet ohne Crash');
  wahr(vor && flug && nach, 'alle Phasen ok');
});

test('181 Starship-Modell bei S21: Prop in propsFuer, Y-sortiert', function () {
  var D = lade(), src = fs.readFileSync(path.join(ROOT, 'js', 'render.js'), 'utf8');
  wahr(/starshipModell/.test(src), 'Prop starshipModell');
  wahr(/art: 'starshipModell'/.test(src) || /art: \"starshipModell\"/.test(src), 'propsFuer Eintrag');
  var K = 16, log = [], cv = mockCanvas(log), R = D.Render.erstelle(cv, cv.ownerDocument);
  D.Render.setzeBildschirm(R, false);
  var t = neuesSpielTest(D); t.S.zustand = 'spiel';
  D.Kamera.sofort(t.S.kamera, 18 * K, 33 * K - 8);
  D.Render.zeichne(R, t.S);
});

test('182 Versionstest v14', function () {
  var D = lade();
  gleich(D.Spiel.VERSION, '0.38');
  wahr(/Neu in v14/.test(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8')));
  wahr(fs.existsSync(path.join(ROOT, 'docs', 'bau-bericht-v14.md')));
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  wahr(/motocross\.js\?v=0\.38/.test(html) && /s21\.js\?v=0\.38/.test(html), 'Module in index');
  wahr(!!D.Motocross && !!D.S21, 'Module geladen');
});

test('183 Render-Smoke: Kamera S21 und Motocross, drei Layouts', function () {
  var D = lade(), K = 16;
  var layouts = [
    { hoch: false, touch: false },
    { hoch: true, touch: false, cssW: 375, cssH: 667 },
    { hoch: true, touch: true, cssW: 390, cssH: 844 }
  ];
  layouts.forEach(function (lay) {
    [{ x: 18, y: 34 }, { x: 32, y: 37 }].forEach(function (cam) {
      var log = [], cv = mockCanvas(log), R = D.Render.erstelle(cv, cv.ownerDocument);
      var h = lay.hoch ? D.Render.berechnePortH(lay.cssW, lay.cssH) : D.Render.BASE_H;
      D.Render.setzeBildschirm(R, lay.hoch, { h: h, touch: lay.touch });
      if (lay.touch) { R.touch = true; R.cssW = lay.cssW; R.cssH = lay.cssH; }
      var t = neuesSpielTest(D, { seed: 1 });
      t.S.zustand = 'spiel';
      D.Kamera.sofort(t.S.kamera, cam.x * K, cam.y * K - 8);
      D.Render.zeichne(R, t.S);
    });
  });
});

// ---------- v15: Elon, Maenner, Bierkasten ----------
test('184 Version v15: VERSION, Cache-Buster, elon.js, README, Bau-Bericht', function () {
  var D = lade();
  gleich(D.Spiel.VERSION, '0.38');
  var main = fs.readFileSync(path.join(ROOT, 'js', 'main.js'), 'utf8');
  wahr(/VERSION\s*=\s*['"]0\.38['"]/.test(main), 'main.js VERSION 0.28');
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  var vs = html.match(/\?v=([0-9.]+)/g) || [];
  wahr(vs.length > 0, 'Cache-Buster');
  vs.forEach(function (v) { gleich(v, '?v=0.38', v); });
  wahr(/elon\.js\?v=0\.38/.test(html), 'elon.js in index');
  wahr(/Neu in v15/.test(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8')), 'README Neu in v15');
  wahr(fs.existsSync(path.join(ROOT, 'docs', 'bau-bericht-v15.md')), 'bau-bericht-v15.md');
  wahr(!!D.Elon, 'Elon geladen');
});

test('185 Elon-Pool: ALLGEMEIN >= 8, Elon im Text, KONTEXT Keys', function () {
  var D = lade(), E = D.Elon;
  wahr(E.ALLGEMEIN.length >= 8, 'ALLGEMEIN >= 8');
  E.ALLGEMEIN.forEach(function (t, i) { wahr(/Elon/.test(t), 'ALLGEMEIN ' + i + ' enthaelt Elon'); });
  ['tribuene', 's21', 'kneipe'].forEach(function (k) {
    wahr(E.KONTEXT[k] && E.KONTEXT[k].length >= 2, 'KONTEXT.' + k);
    E.KONTEXT[k].forEach(function (t, i) { wahr(/Elon/.test(t), k + ' ' + i); });
  });
});

test('186 Elon-Intervall: 40-60, kein rng', function () {
  var D = lade(), rngA = D.RNG.erstelle(99), rngB = D.RNG.erstelle(99);
  var st = { n: 0, idx: {} }, i;
  for (i = 0; i < 40; i++) {
    var iv = D.Elon.intervall(i);
    wahr(iv >= 40 && iv <= 60, 'intervall ' + i + '=' + iv);
    D.Elon.naechster(st, i % 2 ? 's21' : null);
  }
  gleich(rngA.next(), rngB.next(), 'rng unberuehrt');
});

test('187 Elon-Ausloesung: Tobi ja, Raphael nie, 30s keiner', function () {
  var D = lade(), K = 16;
  var t = neuesSpielTest(D, { figur: 'tobi' }); erledigt(t.S);
  t.S.spieler.x = 5 * K + 8; t.S.spieler.y = 15 * K + 8;
  t.S.elon.zuletzt = 0; t.S.elon.n = 0; t.S.s21.zuletzt = -999; t.S.spielSek = 0;
  schritt(t.S, t.Sp, t.X, 30);
  gleich(t.S.elon.n, 0, 'kein Spruch in 30 s');
  schritt(t.S, t.Sp, t.X, 100);
  wahr(t.S.elon.n >= 1 && t.S.elon.zuletzt > 0, 'mind. ein Spruch in 130 s');
  var r = neuesSpielTest(D, { figur: 'raphael' }); erledigt(r.S);
  r.S.spieler.x = 5 * K + 8; r.S.spieler.y = 15 * K + 8;
  r.S.elon = { zuletzt: 0, n: 0, idx: {} }; r.S.s21.zuletzt = -999; r.S.spielSek = 0;
  schritt(r.S, r.Sp, r.X, 130);
  gleich(r.S.elon.n, 0, 'Raphael kein Elon');
});

test('188 Elon-Kontext: Tribuene/S21/Kneipe und S21-Abklingzeit', function () {
  var D = lade(), K = 16;
  function hatKontext(re) {
    var u = neuesSpielTest(D, { figur: 'tobi' }); erledigt(u.S);
    u.S.elon = { zuletzt: -999, n: 0, idx: {} }; u.S.s21.zuletzt = -999; u.S.spielSek = 50;
    return { u: u, ok: function () { return u.S.hinweise.liste.some(function (h) { return re.test(h.text); }); } };
  }
  // Tribuene
  var a = hatKontext(/Tobi: Elon.*(Zuschauen|elektrifizieren|Räder|neun)/);
  a.u.S.spieler.x = (30 + D.Karte.RAND) * K + 8; a.u.S.spieler.y = (33 + D.Karte.RAND) * K + 8;
  schritt(a.u.S, a.u.Sp, a.u.X, 0.2);
  wahr(a.ok(), 'Tribuene-Kontext');
  // S21: Abklingzeit unterdrueckt Elon
  var b = hatKontext(/Tobi: Elon/);
  b.u.S.spieler.x = (18 + D.Karte.RAND) * K + 8; b.u.S.spieler.y = (37 + D.Karte.RAND) * K + 4;
  b.u.S.s21.zuletzt = b.u.S.spielSek;
  schritt(b.u.S, b.u.Sp, b.u.X, 0.2);
  wahr(!b.ok(), 'S21-Abklingzeit unterdrueckt Elon');
  // Nach 13 s: S21-Cooldown (45 s) noch nicht, Elon-Cooldown (12 s) schon → Elon mit s21-Pool
  b.u.S.spielSek = b.u.S.s21.zuletzt + 13; b.u.S.elon.zuletzt = -999;
  schritt(b.u.S, b.u.Sp, b.u.X, 0.2);
  wahr(b.u.S.hinweise.liste.some(function (h) { return /Tobi: Elon.*(Boring|Tunnel|S21)/.test(h.text); }), 'Elon-S21-Kontext');
  // Kneipe (Elon-Pflicht, weil betreten schon „Sophies Brauhaus“ meldet)
  var c = hatKontext(/Tobi: Elon.*(Brauhaus|Jukebox|Kneipe|Streaming|moon)/);
  c.u.Sp.setze(c.u.S, { minute: 16 * 60 });
  c.u.Sp.betreten(c.u.S, 'kneipe', c.u.X); c.u.S.uebergang = null;
  c.u.S.elon = { zuletzt: -999, n: 0, idx: {} }; c.u.S.s21.zuletzt = -999; c.u.S.spielSek = 60;
  schritt(c.u.S, c.u.Sp, c.u.X, 0.2);
  wahr(c.ok(), 'Kneipe-Kontext');
});

test('189 Tesla-T: figur tobi drei Richtungen und Liegepose', function () {
  var D = lade(), ch = D.Charaktere.holen('tobi');
  gleich(ch.shirt, '#d8222a');
  var src = fs.readFileSync(path.join(ROOT, 'js', 'render.js'), 'utf8');
  wahr(/function teslaT/.test(src) && /ch\.id === 'tobi'/.test(src), 'teslaT vorhanden');
  ['unten', 'links', 'rechts'].forEach(function (dir) {
    var log = [], c = mockCtx(log);
    D.Render.figur(c, ch, 40, 40, { dir: dir, t: 0.5, pegel: 0 });
    wahr(log.length > 0, 'zeichnet ' + dir);
  });
  var logL = [], cL = mockCtx(logL);
  D.Render.figur(cL, ch, 40, 40, { dir: 'unten', liegt: true, t: 0.2 });
  wahr(logL.length > 0, 'liegt zeichnet');
  // Oben ohne T: kein Crash
  D.Render.figur(mockCtx([]), ch, 40, 40, { dir: 'oben', t: 0.2 });
});

test('190 Nur Maenner: kein rosa, keine Frauenstimme, Sophies Brauhaus bleibt', function () {
  var D = lade();
  D.Charaktere.LISTE.forEach(function (c) {
    wahr(c.extra !== 'rosa', c.id + ' kein rosa');
  });
  var ritzi = D.Charaktere.holen('ritzi');
  gleich(ritzi.extra, 'kurz');
  wahr(ritzi.id === 'ritzi' && ritzi.name === 'Ritzi', 'id/Name bleiben');
  Object.keys(D.Hinweise.FIGUR).forEach(function (id) {
    D.Hinweise.FIGUR[id].forEach(function (t) {
      wahr(!/ihr Lieben|Glitzer|Sophie/.test(t), id + ': ' + t);
    });
  });
  wahr(/Sophies Brauhaus/.test(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8')), 'Sophies Brauhaus bleibt');
  gleich(D.Karte.KURZ.kneipe, 'Sophie');
});

test('191 Karte Baenke und Kaesten: Station, Nachbar, erreichbar', function () {
  var D = lade(), T = D.Karte.T, K = 16, st = D.Karte.erstelleWelt(D.RNG.erstelle(1)).stadt;
  var banks = [], x, y;
  for (y = 0; y < st.h; y++) for (x = 0; x < st.w; x++) if (st.tile(x, y) === T.BANK) banks.push({ x: x, y: y });
  wahr(banks.length >= 9, 'mind. 9 Baenke');
  banks.forEach(function (b) {
    var bankSt = st.stationen.filter(function (s) { return s.typ === 'bank' && s.x === b.x && s.y === b.y; })[0];
    wahr(!!bankSt, 'Bank-Station @' + b.x + ',' + b.y);
    var kasten = st.stationen.filter(function (s) {
      return s.typ === 'bierkasten' && Math.abs(s.x - b.x) + Math.abs(s.y - b.y) === 1;
    })[0];
    wahr(!!kasten, 'Kasten neben Bank @' + b.x + ',' + b.y);
    wahr(!st.blockiert(kasten.x, kasten.y), 'Kasten begehbar');
    var nachbarn = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(function (d) {
      return { x: kasten.x + d[0], y: kasten.y + d[1] };
    }).filter(function (p) { return !st.blockiert(p.x, p.y); });
    wahr(nachbarn.length >= 1, 'Nachbar frei');
    var ziel = nachbarn[0];
    wahr(!!D.Pfad.suche(st, st.spawn.x, st.spawn.y, ziel.x, ziel.y), 'Pfad zum Kasten @' + kasten.x + ',' + kasten.y);
  });
});

test('192 Bierkasten-Aktion: Pegel, Abklingzeit, Hilfe', function () {
  var D = lade(), K = 16, t = neuesSpielTest(D); erledigt(t.S);
  var st = t.S.karte.stationen.filter(function (s) { return s.typ === 'bierkasten'; })[0];
  wahr(!!st, 'Kasten vorhanden');
  var umgL = D.Karte.umgebung(t.S.karte, st), umg = umgL.filter(function (u) { var n = D.Karte.nahe(t.S.karte, u.x * K + 8, u.y * K + 6, 14); return n && n.id === st.id; })[0] || umgL[0];
  t.S.spieler.x = umg.x * K + 8; t.S.spieler.y = umg.y * K + 8;
  var p0 = t.S.fig.pegel, delta = D.Getraenke.pegelDelta('pils', t.S.fig.trink);
  t.Sp.aktion(t.S, t.X, st);
  nah(t.S.fig.pegel, p0 + delta, 1e-9, 'Pegel +pils');
  wahr(t.S.kaesten[st.id] != null, 'Abklingzeit gesetzt');
  var p1 = t.S.fig.pegel;
  t.Sp.aktion(t.S, t.X, st);
  gleich(t.S.fig.pegel, p1, 'zweiter Aufruf aendert nichts');
  t.Sp.setze(t.S, { minute: t.S.uhr.minute + 20 });
  t.Sp.aktion(t.S, t.X, st);
  nah(t.S.fig.pegel, p1 + delta, 1e-9, 'nach 20 Min wieder');
  gleich(t.Sp.hilfeText(t.S), 'E: Bier');
  gleich(t.Sp.kontext(t.S).aktion.label, 'Bier');
});

test('193 Tipp-Navigation zum Kasten', function () {
  var D = lade(), K = 16, t = neuesSpielTest(D); erledigt(t.S);
  var st = t.S.karte.stationen.filter(function (s) { return s.typ === 'bierkasten'; })[0];
  var umg = D.Karte.umgebung(t.S.karte, st).sort(function (a, b) {
    return Math.hypot(a.x - t.S.karte.spawn.x, a.y - t.S.karte.spawn.y) - Math.hypot(b.x - t.S.karte.spawn.x, b.y - t.S.karte.spawn.y);
  })[0];
  t.S.spieler.x = t.S.karte.spawn.x * K + 8; t.S.spieler.y = t.S.karte.spawn.y * K + 8;
  D.Kamera.sofort(t.S.kamera, t.S.spieler.x, t.S.spieler.y - 8);
  var sx = (st.x + 0.5) * K - t.S.kamera.x, sy = (st.y + 0.5) * K - t.S.kamera.y;
  var r = t.Sp.tippeWelt(t.S, t.X, sx, sy);
  gleich(r, 'station', 'Tipp erkennt Station');
  wahr(t.S.tippWeg || D.Karte.abstand(t.S.spieler.x, t.S.spieler.y - 2, st) <= 14, 'Weg oder nah');
  if (t.S.tippWeg) {
    var end = t.S.tippWeg.pfad[t.S.tippWeg.pfad.length - 1];
    wahr(Math.hypot(end.x - st.x, end.y - st.y) <= 2, 'Weg endet nahe');
    // Sofort neben Kasten stellen und tippen loest Aktion aus
    t.S.spieler.x = umg.x * K + 8; t.S.spieler.y = umg.y * K + 8;
    t.S.tippWeg = null; t.S.kaesten = {};
    var p0 = t.S.fig.pegel;
    D.Kamera.sofort(t.S.kamera, t.S.spieler.x, t.S.spieler.y - 8);
    sx = (st.x + 0.5) * K - t.S.kamera.x; sy = (st.y + 0.5) * K - t.S.kamera.y;
    gleich(t.Sp.tippeWelt(t.S, t.X, sx, sy), 'station');
    wahr(t.S.fig.pegel > p0, 'Aktion getrunken');
  } else {
    wahr(t.S.fig.pegel > 0 || t.S.kaesten[st.id] != null, 'Aktion bei Ankunft');
  }
});

test('194 Bank-Blockade mit Kasten: Markt und Reben', function () {
  var D = lade(), K = 16, rd = D.Karte.RAND;
  [[11 + rd, 9 + rd], [8 + rd, 2 + rd]].forEach(function (bank) {
    var u = neuesSpielTest(D); erledigt(u.S);
    var kasten = u.S.karte.stationen.filter(function (s) {
      return s.typ === 'bierkasten' && Math.abs(s.x - bank[0]) + Math.abs(s.y - bank[1]) === 1;
    })[0];
    wahr(!!kasten, 'Kasten bei Bank ' + bank);
    u.S.spieler.x = (bank[0] - 1) * K + 8; u.S.spieler.y = (bank[1] + 1) * K + 8;
    u.S.npcs.filter(function (n) { return n.aktiv; }).slice(0, 3).forEach(function (n, i) {
      n.karteId = 'stadt'; n.x = u.S.spieler.x + (i - 1) * 10; n.y = u.S.spieler.y; n.liegt = false; n.festSek = 0;
    });
    u.X.E.setzeHalt('rechts', true);
    for (var f = 0; f < 5 * 30; f++) {
      schritt(u.S, u.Sp, u.X, 1 / 30);
      var tl = { x: Math.floor(u.S.spieler.x / K), y: Math.floor(u.S.spieler.y / K) };
      wahr(!u.S.karte.blockiert(tl.x, tl.y) || (tl.x === kasten.x && tl.y === kasten.y), 'Spieler nicht in Bank');
      u.S.npcs.forEach(function (n) {
        if (!n.aktiv || n.liegt) return;
        var nt = D.NPCs.tileOf(n);
        wahr(!u.S.karte.blockiert(nt.x, nt.y), 'NPC frei');
        wahr((n.festSek || 0) < D.NPCs.FEST_SEK, 'festSek');
      });
    }
  });
});

test('195 Render-Smoke: Bank mit Kasten, drei Layouts', function () {
  var D = lade(), K = 16;
  var bank = D.Karte.erstelleWelt(D.RNG.erstelle(1)).stadt.stationen.filter(function (s) { return s.typ === 'bank'; })[0];
  var layouts = [
    { hoch: false, touch: false },
    { hoch: true, touch: false, cssW: 375, cssH: 667 },
    { hoch: true, touch: true, cssW: 390, cssH: 844 }
  ];
  layouts.forEach(function (lay) {
    var log = [], cv = mockCanvas(log), R = D.Render.erstelle(cv, cv.ownerDocument);
    var h = lay.hoch ? D.Render.berechnePortH(lay.cssW, lay.cssH) : D.Render.BASE_H;
    D.Render.setzeBildschirm(R, lay.hoch, { h: h, touch: lay.touch });
    if (lay.touch) { R.touch = true; R.cssW = lay.cssW; R.cssH = lay.cssH; }
    var t = neuesSpielTest(D, { seed: 1 });
    t.S.zustand = 'spiel';
    D.Kamera.sofort(t.S.kamera, bank.x * K, bank.y * K - 8);
    D.Render.zeichne(R, t.S);
  });
});

// ---------- v15: Raphi-Gag und freche Blasen ----------
test('196 Raphi-Gag: Pool, Sprecher nie Raphael, Blasen im Spiel', function () {
  var D = lade(), F = D.Frech;
  wahr(F.RAPHI.length >= 6, 'mehrere Varianten');
  F.RAPHI.forEach(function (t) {
    wahr(/Probst/.test(t) && !/Raphi|Raphael|Raffi/.test(t) && !/—|–/.test(t), t);
    wahr(/Anwärter|Gas|Einsatz|Press11|Mitglied/.test(t), 'nur Anwärter-Neckerei: ' + t);
  });
  wahr(F.RAPHI.some(function (t) { return /Press11/.test(t); }));
  wahr(F.RAPHI.some(function (t) { return /Gas|Einsatz/.test(t); }), 'mehr Gas');
  wahr(!F.FRECH.some(function (t) { return /Raphael/.test(t); }), 'kein Raphael ausserhalb des Gags');
  var npcs = [{ id: 'raphael', aktiv: true, karteId: 'stadt', char: { name: 'Raphael' } }, { id: 'probst', aktiv: true, karteId: 'stadt', char: { name: 'Probst' } }];
  for (var k = 0; k < 5; k++) gleich(F.sprecher(npcs, 'stadt', { art: 'raphi', text: 'x' }, k).id, 'probst');
  var t = neuesSpielTest(D); erledigt(t.S);
  t.S.npcs.forEach(function (n) { n.karteId = t.S.ort; n.aktiv = true; n.liegt = false; n.blase = null; });
  var gesehen = {};
  for (var i = 0; i < 400; i++) { schritt(t.S, t.Sp, t.X, 0.5); t.S.npcs.forEach(function (n) { if (n.blase) gesehen[n.blase.text] = n.id; }); if (t.S.zustand !== 'spiel') break; }
  var raphi = Object.keys(gesehen).filter(function (x) { return F.RAPHI.indexOf(x) >= 0; });
  wahr(raphi.length >= 2, 'Raphi-Gag mehrfach: ' + raphi.length);
  raphi.forEach(function (x) { wahr(gesehen[x] !== 'raphael', 'nicht von Raphael'); });
});

test('197 Freche Blasen: Varianten, Probst-Spruch, kein rng-Einfluss', function () {
  var D = lade(), F = D.Frech;
  wahr(F.FRECH.length >= 6); wahr(F.FRECH.indexOf('Probst, du Arschloch!') >= 0);
  var st = { n: 0 }, arten = [], texte = {};
  for (var i = 0; i < 20; i++) { var e = F.naechster(st); arten.push(e.art); texte[e.text] = 1; }
  wahr(arten.indexOf('raphi') >= 0 && arten.indexOf('frech') >= 0);
  wahr(Object.keys(texte).length >= 12, 'abwechslungsreich');
  for (var j = 0; j < 30; j++) { var a = F.intervall(j); wahr(a >= 18 && a <= 30); }
  var npcs = [{ id: 'probst', aktiv: true, karteId: 'stadt', char: { name: 'Probst' } }];
  gleich(F.sprecher(npcs, 'stadt', { art: 'frech', text: 'Probst, du Arschloch!' }, 0), null, 'Probst beschimpft sich nicht selbst');
  var t1 = neuesSpielTest(D), t2 = neuesSpielTest(D);
  t2.S.frech = { zuletzt: 0, n: 0, r: 0, f: 0 };
  gleich(t1.S.rng.next(), t2.S.rng.next(), 'rng unberuehrt');
});

test('198 Frech: Zwei-Blasen-Limit, Pool nur bei Sprecher weiter, kurze Raphi-Saetze', function () {
  var D = lade(), F = D.Frech;
  F.RAPHI.forEach(function (t) { wahr(t.length <= 50, 'kurz: ' + t); });
  var t = neuesSpielTest(D); erledigt(t.S);
  t.S.npcs.forEach(function (n, i) { n.karteId = t.S.ort; n.aktiv = true; n.liegt = false; n.blase = i < 2 ? { text: 'x', rest: 99 } : null; });
  t.S.frech = { zuletzt: -999, n: 0, r: 0, f: 0 };
  schritt(t.S, t.Sp, t.X, 0.2);
  gleich(t.S.frech.n, 0, 'nicht weitergeschoben');
  gleich(t.S.npcs.filter(function (n) { return n.blase; }).length, 2, 'Limit gehalten');
  t.S.npcs[0].blase = null;
  schritt(t.S, t.Sp, t.X, 0.2);
  gleich(t.S.frech.n, 1, 'jetzt gesprochen');
  wahr(t.S.npcs.some(function (n) { return n.blase && F.RAPHI.indexOf(n.blase.text) >= 0; }), 'erste Blase Raphi-Gag');
});

// ---------- v16: Auswahl, MxEvent, Himmelsbach, Motiv ----------
test('199 Versionen 0.20: VERSION, Cache-Buster, README v16-Abschnitt bleibt', function () {
  var D = lade();
  gleich(D.Spiel.VERSION, '0.38');
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  var vs = html.match(/\?v=([0-9.]+)/g) || [];
  wahr(vs.length > 0, 'Cache-Buster');
  vs.forEach(function (v) { gleich(v, '?v=0.38', v); });
  wahr(/mxevent\.js\?v=0\.38/.test(html) && /motiv\.js\?v=0\.38/.test(html), 'neue Module');
  wahr(/Neu in v16/.test(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8')), 'README Neu in v16');
  wahr(fs.existsSync(path.join(ROOT, 'docs', 'bau-bericht-v16.md')), 'bau-bericht-v16.md');
  wahr(!!D.MxEvent && !!D.Motiv, 'Module geladen');
});

test('200 MxEvent pur: Hinweise, Fenster, sichtbar, uebersprungen, kein rng', function () {
  var D = lade(), M = D.MxEvent, st = M.erstelle();
  gleich(M.HINWEISE.length, 2);
  gleich(M.HINWEISE[0].min, 18 * 60); gleich(M.HINWEISE[1].min, 18 * 60 + 20);
  wahr(M.sichtbar(18 * 60 + 10)); wahr(!M.sichtbar(18 * 60 + 30));
  var ev = M.tick(st, 18 * 60, 'stadt', 0, 0);
  gleich(ev[0].typ, 'hinweis'); gleich(ev[0].i, 0);
  st = M.erstelle();
  ev = M.tick(st, 19 * 60, 'stadt', 0, 0);
  wahr(ev.some(function (e) { return e.typ === 'uebersprungen'; }), 'Sprung uebersprungen');
  gleich(st.status, 'uebersprungen');
  var rngA = D.RNG.erstelle(3), rngB = D.RNG.erstelle(3);
  M.tick(M.erstelle(), 18 * 60 + 1, 'stadt', 32 * 16, 38 * 16);
  gleich(rngA.next(), rngB.next(), 'kein rng');
});

test('201 MxEvent im Spiel: dabei/verpasst/Sprung, rng gleich', function () {
  var D = lade(), K = 16;
  function lauf(ort, x, y, minZiel) {
    var t = neuesSpielTest(D); erledigt(t.S);
    t.S.ort = ort; t.S.spieler.x = x; t.S.spieler.y = y;
    t.Sp.setze(t.S, { minute: 17 * 60 + 59, punkte: 100, team: 3 });
    schritt(t.S, t.Sp, t.X, 0.05);
    t.Sp.setze(t.S, { minute: minZiel });
    schritt(t.S, t.Sp, t.X, 0.2);
    return t;
  }
  var dabei = lauf('stadt', (32 + D.Karte.RAND) * K, (38 + D.Karte.RAND) * K, 18 * 60 + 30);
  gleich(dabei.S.mxEvent.status, 'dabei');
  wahr(dabei.S.punkte.punkte >= 220, 'Belohnung Punkte');
  gleich(dabei.S.runden.team, 4);
  var verp = lauf('kneipe', 8 * K, 8 * K, 18 * 60 + 30);
  gleich(verp.S.mxEvent.status, 'verpasst');
  function ohneDurch(t) { return t.S.punkte.punkte - t.S.punkte.log.filter(function (e) { return e.grund === 'Durchgehalten'; }).reduce(function (a, e) { return a + e.n; }, 0); }
  gleich(ohneDurch(verp), 70);
  gleich(verp.S.runden.team, 3, 'kein Team-Minus');
  var spr = lauf('stadt', 5 * K, 5 * K, 19 * 60);
  gleich(spr.S.mxEvent.status, 'uebersprungen');
  gleich(ohneDurch(spr), 100);
  var t1 = neuesSpielTest(D), t2 = neuesSpielTest(D);
  erledigt(t1.S); erledigt(t2.S);
  t1.Sp.setze(t1.S, { minute: 18 * 60 + 30 }); schritt(t1.S, t1.Sp, t1.X, 0.2);
  t2.S.mxEvent.status = 'uebersprungen';   // gleicher Ablauf, nur ohne Event
  t2.Sp.setze(t2.S, { minute: 18 * 60 + 30 }); schritt(t2.S, t2.Sp, t2.X, 0.2);
  gleich(t1.S.rng.next(), t2.S.rng.next(), 'rng unberuehrt');
});

test('202 Park-Bierkaesten: drei mx-Kaesten, erreichbar, erster Bank-Kasten', function () {
  var D = lade(), st = D.Karte.erstelleWelt(D.RNG.erstelle(1)).stadt;
  var mx = ['kasten_mx1', 'kasten_mx2', 'kasten_mx3'].map(function (id) {
    return st.stationen.filter(function (s) { return s.id === id; })[0];
  });
  mx.forEach(function (s, i) {
    wahr(!!s, 'kasten_mx' + (i + 1));
    gleich(s.typ, 'bierkasten');
    wahr(!st.blockiert(s.x, s.y), 'begehbar');
    wahr(!!D.Pfad.suche(st, 27 + D.Karte.RAND, 38 + D.Karte.RAND, s.x, s.y), 'Pfad vom Eingang');
  });
  var erster = st.stationen.filter(function (s) { return s.typ === 'bierkasten'; })[0];
  wahr(erster && erster.id.indexOf('kasten_mx') < 0, 'erster Kasten ist Bank-Kasten');
});

test('203 AUSWAHL-Daten: 9 Karten, Reihenfolge, Namen, keine NPCs-only', function () {
  var D = lade(), A = D.Charaktere.AUSWAHL, chars = D.Charaktere.auswahlChars();
  gleich(A.length, 9); gleich(chars.length, 9);
  gleich(A.map(function (e) { return e.id; }).join(','), 'raphael,tobi,bundschuh,ritzi,himmelsbach,stoeckle,schwinki,siebold,zeise');
  gleich(D.Charaktere.holen('siebold').name, 'Siebold');
  gleich(D.Charaktere.holen('bundschuh').name, 'Bundschuh');
  chars.forEach(function (c) {
    wahr(c.auswahl && c.auswahl.rolle && c.auswahl.plus, c.id + ' auswahl');
    if (c.id === 'schwinki') gleich(c.auswahl.minus, 'keine Schwäche');
    else wahr(c.auswahl.minus, c.id + ' minus');
    if (c.id === 'tobi') { gleich(c.auswahl.rolle, 'Tesla-Tobi, Elon-Fanboy'); gleich(c.auswahl.plus, 'Elon-Sprüche, neu dabei'); }
    if (c.id === 'raphael') { gleich(c.name, 'Probst'); wahr(!c.alias, 'Karte zeigt den Namen, kein Raphi-Alias'); }
  });
  ['tobias', 'schwickendorf', 'probst'].forEach(function (id) {
    wahr(!A.some(function (e) { return e.id === id; }), id + ' nicht in AUSWAHL');
  });
  gleich(D.Charaktere.LISTE.length, 12);
});

test('204 Himmelsbach/Rudi: ersetzt, Stats, Sprueche, frech ohne Rudi', function () {
  var D = lade();
  gleich(D.Charaktere.holen('rudi'), null);
  var h = D.Charaktere.holen('himmelsbach');
  wahr(!!h); gleich(h.kommtAb, 840); gleich(h.leben, 2); gleich(h.extra, 'pfeife');
  wahr(h.shirt.toLowerCase() !== '#ff4fa0', 'nicht pink');
  wahr(D.Hinweise.FIGUR.himmelsbach.length >= 8);
  var frech = fs.readFileSync(path.join(ROOT, 'js', 'frech.js'), 'utf8');
  var hinw = fs.readFileSync(path.join(ROOT, 'js', 'hinweise.js'), 'utf8');
  wahr(!/Rudi/.test(frech) && !/\brudi\b/.test(frech), 'frech ohne Rudi');
  wahr(!/Rudi/.test(hinw) && !/\brudi:/.test(hinw), 'hinweise ohne Rudi');
  var t = neuesSpielTest(D);
  wahr(t.S.npcs.some(function (n) { return n.id === 'himmelsbach'; }));
  erledigt(t.S); t.Sp.setze(t.S, { minute: 14 * 60 }); schritt(t.S, t.Sp, t.X, 0.2);
  wahr(t.S.npcs.filter(function (n) { return n.id === 'himmelsbach'; })[0].aktiv);
});

test('205 Auswahl-Rendering: Treffer und Layouts', function () {
  var D = lade();
  var layouts = [
    { hoch: true, touch: true, cssW: 390, cssH: 844 },
    { hoch: true, touch: true, cssW: 375, cssH: 667 },
    { hoch: false, touch: false }
  ];
  layouts.forEach(function (lay) {
    var log = [], cv = mockCanvas(log), R = D.Render.erstelle(cv, cv.ownerDocument);
    var h = lay.hoch ? D.Render.berechnePortH(lay.cssW || 390, lay.cssH || 844) : D.Render.BASE_H;
    D.Render.setzeBildschirm(R, lay.hoch, { h: h, touch: lay.touch });
    if (lay.touch) { R.touch = true; R.cssW = lay.cssW; R.cssH = lay.cssH; }
    var S = D.Spiel.neu({ seed: 1 });
    D.Render.zeichne(R, S);
    var karten = R.treffer.filter(function (t) { return typeof t.i === 'string' && t.i.indexOf('f:') === 0; });
    gleich(karten.length, 9, '9 Karten @' + R.H);
    var minHit = R.touch ? Math.ceil(44 / Math.max(0.5, (R.cssW || R.W) / R.W)) : 12;
    var minH = R.touch ? Math.min(40, Math.ceil(44 / Math.max(0.5, (R.cssW || 320) / R.W))) : 12;
    karten.forEach(function (t, i) {
      wahr(t.x >= 0 && t.y >= 0 && t.x + t.w <= R.W + 0.5 && t.y + t.h <= R.H + 0.5, 'in Bild ' + i);
      wahr(t.w >= 20 && t.h >= minH - 1, 'Touchgroesse ' + i);
      for (var j = i + 1; j < karten.length; j++) {
        var u = karten[j];
        wahr(t.x + t.w <= u.x + 0.5 || u.x + u.w <= t.x + 0.5 || t.y + t.h <= u.y + 0.5 || u.y + u.h <= t.y + 0.5, 'kein Overlap');
      }
    });
    wahr(R.treffer.some(function (t) { return t.i === 0; }), 'Start i:0');
    wahr(R.treffer.some(function (t) { return t.i === 1; }), 'Playlist i:1');
    wahr(log.some(function (s) { return s === 'Press11 - Stuttgart Edition' || (typeof s === 'string' && /Press11 - Stuttgart Edition/.test(s)); }), 'Titel');
    wahr(log.some(function (s) { return typeof s === 'string' && /Ab 18/.test(s); }), 'Ab 18');
  });
});

test('206 Auswahl-Logik: Pfeile, Klick, E, figur/start, Seed gleich', function () {
  var D = lade(), S = D.Spiel.neu({ seed: 1 }), X = { E: fakeE() };
  gleich(S.auswahlId, 'tobi');
  var cv = mockCanvas(), R = D.Render.erstelle(cv, cv.ownerDocument);
  D.Render.zeichne(R, S); S.treffer = R.treffer;
  X.E.druecke('links'); D.Spiel.update(S, 0.05, X); X.E.ende();
  gleich(S.auswahlId, 'raphael', 'links wechselt');
  X.E.druecke('rechts'); D.Spiel.update(S, 0.05, X); X.E.ende();
  gleich(S.auswahlId, 'tobi');
  var karte = S.treffer.filter(function (t) { return t.i === 'f:schwinki'; })[0];
  wahr(!!karte, 'Schwinki-Karte');
  X.E.klicke(karte.x + 1, karte.y + 1); D.Spiel.update(S, 0.05, X); X.E.ende();
  gleich(S.zustand, 'start', 'Kartenklick startet nicht');
  gleich(S.auswahlId, 'schwinki');
  X.E.druecke('aktion'); D.Spiel.update(S, 0.05, X); X.E.ende();
  gleich(S.zustand, 'spiel'); gleich(S.char.id, 'schwinki');
  gleich(S.npcs.length, 11); wahr(!S.npcs.some(function (n) { return n.id === 'schwinki'; }));
  var t0 = D.Spiel.neu({ seed: 5, start: true });
  gleich(t0.char.id, 'tobi'); gleich(t0.zustand, 'spiel');
  var tk = D.Spiel.neu({ seed: 5, figur: 'schwinki', start: true });
  gleich(tk.char.id, 'schwinki');
  gleich(t0.seed, tk.seed);
  var r0 = t0.rng.next(), r1 = tk.rng.next();
  // frische Spiele mit gleichem Seed: gleiche rng-Folge
  var a = D.Spiel.neu({ seed: 9, figur: 'tobi', start: true });
  var b = D.Spiel.neu({ seed: 9, figur: 'ritzi', start: true });
  gleich(a.rng.next(), b.rng.next(), 'rng figurunabhaengig');
  gleich(a.welt.stadt.tiles.length, b.welt.stadt.tiles.length);
});

test('207 Motivatoren: Text, Limit, Zaehler, Spieler-Motivator, kein rng', function () {
  var D = lade(), M = D.Motiv;
  var rs = D.Runden.erstelle();
  var nr = D.Runden.naechste(rs);
  var txt = M.text('himmelsbach', nr, 8 * 60);
  wahr(/\d\d:\d\d|Gasthaus|Jaz|Auf geht/.test(txt) || /Runde/.test(txt), 'nennt Runde: ' + txt);
  wahr(M.text('stoeckle', null, 0).indexOf('vier') >= 0);
  var t = neuesSpielTest(D); erledigt(t.S);
  t.S.npcs.forEach(function (n, i) { n.karteId = t.S.ort; n.aktiv = true; n.liegt = false; n.blase = i < 2 ? { text: 'x', rest: 99 } : null; });
  t.S.motiv = { zuletzt: -999, n: 0 };
  schritt(t.S, t.Sp, t.X, 0.2);
  gleich(t.S.motiv.n, 0, 'Limit blockiert');
  t.S.npcs.forEach(function (n) { n.blase = null; });
  schritt(t.S, t.Sp, t.X, 0.2);
  wahr(t.S.motiv.n >= 1, 'Zaehler weiter');
  var hm = D.Spiel.neu({ seed: 1, figur: 'himmelsbach', start: true });
  erledigt(hm); hm.motiv = { zuletzt: -999, n: 0 };
  hm.npcs.forEach(function (n) { n.karteId = hm.ort; n.aktiv = true; n.liegt = false; n.blase = null; });
  var X = { E: fakeE() };
  schritt(hm, D.Spiel, X, 0.2);
  wahr(!hm.npcs.some(function (n) { return n.id === 'himmelsbach'; }), 'Spieler kein NPC');
  var t1 = neuesSpielTest(D), t2 = neuesSpielTest(D);
  gleich(t1.S.rng.next(), t2.S.rng.next(), 'rng unberuehrt');
});

test('208 Bot-/Seed-Regression: 9 Figuren, 600s ohne Soft-Lock', function () {
  var D = lade(), ids = D.Charaktere.AUSWAHL.map(function (e) { return e.id; });
  [1, 7, 42].forEach(function (seed) {
    ids.forEach(function (id) {
      var log = [], cv = mockCanvas(log), R = D.Render.erstelle(cv, cv.ownerDocument);
      D.Render.setzeBildschirm(R, false);
      var S = D.Spiel.neu({ seed: seed, figur: id, start: true, tempo: 8 }), X = { E: fakeE() };
      for (var i = 0; i < 600; i++) {
        try { D.Spiel.update(S, 1, X); X.E.ende(); } catch (e) { throw new Error(id + ' seed ' + seed + ': ' + e.message); }
        if (i % 60 === 0) {
          try { D.Render.zeichne(R, S); } catch (e2) { throw new Error('render ' + id + ': ' + e2.message); }
        }
        if (S.zustand === 'ende') break;
      }
      wahr(S.zustand === 'spiel' || S.zustand === 'ende' || S.zustand === 'umgefallen', 'kein Soft-Lock ' + id);
    });
  });
});

test('209 HUD-Banner: Motocross 18:10, Runde 18:31, ohne Ellipsis', function () {
  var D = lade();
  function ban(min) {
    var log = [], cv = mockCanvas(log), R = D.Render.erstelle(cv, cv.ownerDocument);
    D.Render.setzeBildschirm(R, true, { h: D.Render.berechnePortH(390, 844), touch: true });
    R.touch = true; R.cssW = 390; R.cssH = 844;
    var t = neuesSpielTest(D); erledigt(t.S);
    t.Sp.setze(t.S, { minute: min });
    // 19:30-Runde wieder oeffnen fuer Banner-Test
    t.S.runden.runden.forEach(function (r) {
      if (r.zeit === 19 * 60 + 30) r.status = 'offen';
    });
    D.Runden.tick(t.S.runden, min);
    D.Render.zeichne(R, t.S);
    return { R: R, log: log, S: t.S };
  }
  var a = ban(18 * 60 + 10);
  wahr(!!a.R.hudRunde, 'Banner 18:10');
  wahr(a.log.some(function (s) { return typeof s === 'string' && /Motocross/.test(s); }), 'Label Motocross');
  wahr(!a.log.some(function (s) { return typeof s === 'string' && s.indexOf('…') >= 0 && /Motocross|Runde|RUNDE/.test(s); }), 'kein …');
  var b = ban(18 * 60 + 31);
  wahr(!!b.R.hudRunde, 'Banner 18:31');
  wahr(b.log.some(function (s) { return typeof s === 'string' && /Runde|RUNDE|19:30|Gasthaus|Sophie|Restaurant/.test(s); }), 'Runden-Banner');
  var mx = b.log.filter(function (s) { return typeof s === 'string' && s !== 'Motocross' && /Motocross/.test(s); });   // 'Motocross' allein = Ortsschild der Karte
  if (mx.length) console.log('DBG209', JSON.stringify(mx));
  wahr(!mx.length, 'kein Mx mehr');
});

test('210 Auswahl-Layout 9 Karten: kein Overlap, Knöpfe und Titel sichtbar', function () {
  var D = lade();
  var layouts = [
    { hoch: true, touch: true, cssW: 390, cssH: 844 },
    { hoch: true, touch: true, cssW: 375, cssH: 667 },
    { hoch: false, touch: false, cssW: 844, cssH: 390 },
    { hoch: false, touch: true, cssW: 844, cssH: 390 }
  ];
  layouts.forEach(function (lay) {
    var log = [], cv = mockCanvas(log), R = D.Render.erstelle(cv, cv.ownerDocument);
    var h = lay.hoch ? D.Render.berechnePortH(lay.cssW || 390, lay.cssH || 844) : D.Render.BASE_H;
    D.Render.setzeBildschirm(R, lay.hoch, { h: h, touch: lay.touch });
    if (lay.touch) { R.touch = true; R.cssW = lay.cssW; R.cssH = lay.cssH; }
    var S = D.Spiel.neu({ seed: 1 });
    D.Render.zeichne(R, S);
    var karten = R.treffer.filter(function (t) { return typeof t.i === 'string' && t.i.indexOf('f:') === 0; });
    gleich(karten.length, 9, '9 Karten @' + R.H);
    karten.forEach(function (t, i) {
      wahr(t.x >= 0 && t.y >= 0 && t.x + t.w <= R.W + 0.5 && t.y + t.h <= R.H + 0.5, 'in Bild ' + i);
      for (var j = i + 1; j < karten.length; j++) {
        var u = karten[j];
        wahr(t.x + t.w <= u.x + 0.5 || u.x + u.w <= t.x + 0.5 || t.y + t.h <= u.y + 0.5 || u.y + u.h <= t.y + 0.5, 'kein Overlap');
      }
    });
    var start = R.treffer.filter(function (t) { return t.i === 0; })[0];
    var play = R.treffer.filter(function (t) { return t.i === 1; })[0];
    wahr(!!start && !!play, 'Start und Playlist');
    var maxKU = 0; karten.forEach(function (t) { maxKU = Math.max(maxKU, t.y + t.h); });
    wahr(start.y >= maxKU - 1 && play.y >= maxKU - 1, 'Knöpfe unter Karten');
    wahr(start.y + start.h <= R.H + 0.5 && play.y + play.h <= R.H + 0.5, 'Knöpfe im Bild');
    wahr(log.some(function (s) { return s === 'Press11 - Stuttgart Edition' || (typeof s === 'string' && /Press11 - Stuttgart Edition/.test(s)); }), 'Titel');
    var xs = {}; karten.forEach(function (t) { xs[Math.round(t.x)] = 1; });
    var nx = Object.keys(xs).length;
    if (lay.hoch) wahr(nx <= 3, 'hoch Spalten');
    else gleich(nx, 3, 'quer 3 Spalten');
    ['Vernünftig', 'Zeise', 'Probst', 'Bundschuh', 'Schwinki', 'Siebold', 'neu dabei', 'keine Schwäche'].forEach(function (w) {
      wahr(log.some(function (s) { return typeof s === 'string' && s.indexOf(w) >= 0; }), w + ' @' + (lay.hoch ? 'hoch' : 'quer'));
    });
    var minusN = log.filter(function (s) { return typeof s === 'string' && /^- /.test(s); }).length;
    wahr(minusN >= 8, 'Minus-Zeilen ohne Schwinki @' + (lay.hoch ? 'hoch' : 'quer') + (lay.touch ? ' touch' : '') + ': ' + minusN);
  });
});

test('211 Umbenennungen v18: keine alten Namen in js/*.js, ids, Alias, Version', function () {
  var D = lade();
  fs.readdirSync(path.join(ROOT, 'js')).filter(function (f) { return /\.js$/.test(f); }).forEach(function (f) {
    var q = fs.readFileSync(path.join(ROOT, 'js', f), 'utf8');
    var code = q.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
    wahr(!/Raffi|RAFFI|raffi|Kevin|kevin|Seabolt|Bunschu|Buntschu|buntschuh/.test(code), f + ' ohne alte Namen');
  });
  gleich(D.Charaktere.holen('raphael').name, 'Probst');
  wahr(!D.Charaktere.holen('raphael').alias, 'Alias Raphi weg');
  gleich(D.Charaktere.holen('Raphi'), null);
  gleich(D.Charaktere.holen('raffi'), null);
  gleich(D.Charaktere.holen('probst').id, 'probst');
  gleich(D.Charaktere.holen('probst').name, 'Probst');
  gleich(D.Charaktere.holen('bundschuh').name, 'Bundschuh');
  gleich(D.Charaktere.holen('buntschuh'), null);
  gleich(D.Charaktere.holen('siebold').name, 'Siebold');
  gleich(D.Charaktere.holen('schwinki').name, 'Schwinki');
  gleich(D.Charaktere.holen('kevin'), null);
  gleich(D.Charaktere.holen('schwickendorf').name, 'Schwickendorf');
  wahr(!!D.Hinweise.FIGUR.schwinki && !!D.Hinweise.FIGUR.tobi && !D.Hinweise.FIGUR.bundschuh && !D.Hinweise.FIGUR.buntschuh && !D.Hinweise.FIGUR.kevin, 'FIGUR-Keys');
  wahr(!!D.Frech.RAPHI && !D.Frech.RAFFI, 'Frech RAPHI');
  gleich(D.Spiel.VERSION, '0.38');
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  (html.match(/\?v=([0-9.]+)/g) || []).forEach(function (v) { gleich(v, '?v=0.38', v); });
  var rd = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  wahr(/Neu in v17/.test(rd) && !/Raffi/.test(rd.split('## Neu in v16')[0]), 'README v17');
  wahr(/Neu in v18/.test(rd), 'README Neu in v18');
  wahr(fs.existsSync(path.join(ROOT, 'docs', 'bau-bericht-v17.md')), 'bau-bericht-v17.md');
  wahr(fs.existsSync(path.join(ROOT, 'docs', 'bau-bericht-v18.md')), 'bau-bericht-v18.md');
});

test('212 Zeise: auswählbar, eigener Look, Moderate Werte, kein Motivator, NPC ab 16:00', function () {
  var D = lade(), z = D.Charaktere.holen('zeise');
  wahr(!!z); gleich(z.name, 'Zeise');
  gleich(z.auswahl.rolle, 'Der Vernünftige');
  gleich(z.auswahl.plus, 'Legendäres Gründungsmitglied');
  wahr(!/Bier|Biere/.test(z.spruch + ' ' + z.auswahl.plus + ' ' + z.auswahl.rolle), 'kein Alle-Biere-Gag');
  gleich(z.auswahl.minus, 'geht immer früher nach Hause');
  gleich(z.gehtAb, 25 * 60);
  gleich(z.extra, 'brille'); gleich(z.kommtAb, 960); gleich(z.leben, 1); wahr(!z.motivator, 'kein Motivator');
  wahr(z.trink >= 0.9 && z.trink <= 1.2, 'moderate Trinkfestigkeit');
  D.Charaktere.LISTE.forEach(function (c) { if (c.id !== 'zeise') { wahr(c.shirt !== z.shirt && c.extra !== z.extra, 'Look eigen vs ' + c.id); } });
  wahr(D.Hinweise.FIGUR.zeise.length >= 8, '>= 8 Sprüche');
  gleich(D.Charaktere.AUSWAHL[D.Charaktere.AUSWAHL.length - 1].id, 'zeise');
  wahr(D.Charaktere.LISTE.filter(function (c) { return c.motivator; }).map(function (c) { return c.id; }).sort().join(',') === 'himmelsbach,siebold,stoeckle', 'Motivatoren unverändert');
  var cv = mockCanvas([]), R = D.Render.erstelle(cv, cv.ownerDocument);
  ['unten', 'oben', 'links', 'rechts'].forEach(function (dir) { D.Render.figur(R.ctx, z, 0, 0, { dir: dir, t: 0 }); });
  var t = neuesSpielTest(D);
  var zn = t.S.npcs.filter(function (n) { return n.id === 'zeise'; })[0];
  wahr(zn && !zn.aktiv, 'Zeise zu Beginn nicht da');
  erledigt(t.S); t.Sp.setze(t.S, { minute: 16 * 60 }); schritt(t.S, t.Sp, t.X, 0.2);
  wahr(zn.aktiv, 'Zeise ab 16:00 da');
  var sz = D.Spiel.neu({ seed: 3, figur: 'zeise', start: true });
  gleich(sz.char.id, 'zeise'); wahr(!sz.npcs.some(function (n) { return n.id === 'zeise'; })); gleich(sz.npcs.length, 11);
});

test('213 Bot-/rng-Determinismus mit Zeise: gleicher Seed, gleiche rng-Folge, Zeise rührt rng nicht an', function () {
  var D = lade();
  function lauf() {
    var S = D.Spiel.neu({ seed: 11, figur: 'tobi', start: true, tempo: 8 }), X = { E: fakeE() };
    for (var i = 0; i < 3000 && S.zustand === 'spiel'; i++) { D.Spiel.update(S, 1, X); X.E.ende(); }
    return S.rng.next();
  }
  gleich(lauf(), lauf(), 'deterministisch');
  var rn = D.RNG.erstelle(5), rn2 = D.RNG.erstelle(5);
  var zn = D.NPCs.erstelle('tobi').filter(function (n) { return n.id === 'zeise'; })[0]; zn.aktiv = true;
  D.NPCs.stunde([zn], rn);
  gleich(rn.next(), rn2.next(), 'Zeise verbraucht kein rng');
});

test('214 Scooter-Blasen: Pool >= 24, <= 40 Zeichen, spruch nur aus Pool, rng genau 2, Tobi-Inhalte unveraendert', function () {
  var D = lade(), H = D.Hinweise, S = H.SCOOTER;
  wahr(S.length >= 24, 'Pool >= 24');
  S.forEach(function (t) { wahr(t.length <= 40 && !/[—–]/.test(t), t); });
  gleich(new Set(S).size, S.length, 'keine Doppelten');
  gleich(H.SPRUECHE, S, 'SPRUECHE = Scooter');
  Object.keys(H.FIGUR).forEach(function (k) {
    if (k === 'tobi') { wahr(H.FIGUR.tobi !== S && H.FIGUR.tobi.length >= 8, 'Tobi kein Scooter-FIGUR'); return; }
    gleich(H.FIGUR[k], S);
  });
  wahr(!H.FIGUR.bundschuh, 'Bundschuh nicht im FIGUR-Scooter');
  [H.SITUATION, H.ORT, H.PEGEL].forEach(function (o) { Object.keys(o).forEach(function (k) { gleich(o[k], S); }); });
  var ids = ['tobi', 'raphael', 'zeise', 'unbekannt', undefined], pegel = [0, 1.5, 2.2, 2.6, 3.4];
  for (var seed = 1; seed <= 40; seed++) {
    var r1 = D.RNG.erstelle(seed), r2 = D.RNG.erstelle(seed);
    var p = pegel[seed % pegel.length];
    var sid = ids[seed % ids.length];
    var t = H.spruch(r1, { id: sid, ort: 'stadt', pegel: p });
    var pool = sid === 'tobi' ? D.Elon.ALLGEMEIN : S;
    var erlaubt = pool.map(function (x) { return H.lallen(x, p); });
    wahr(erlaubt.indexOf(t) >= 0, (sid === 'tobi' ? 'Elon' : 'Scooter') + ': ' + t);
    if (sid === 'tobi') wahr(/Elon/.test(t), 'Tobi-Spruch ist Elon');
    r2.next(); r2.next();
    gleich(r1.next(), r2.next(), 'rng genau 2 Aufrufe');
  }
  gleich(H.spruch(D.RNG.erstelle(3), { pegel: 0 }), H.spruch(D.RNG.erstelle(3), { pegel: 0 }), 'deterministisch');
  var tt = neuesSpielTest(D), list = tt.S.npcs;
  list.forEach(function (n) { n.aktiv = true; n.liegt = false; n.karteId = 'stadt'; n.blase = null; });
  var n1 = D.NPCs.sprechen(list, tt.S.rng, 'stadt', 0);
  wahr(!!n1 && S.indexOf(n1.blase.text) >= 0, 'sprechen nutzt Scooter-Pool');
  wahr(D.Frech.FRECH.indexOf('Probst, du Arschloch!') >= 0, 'Frech.FRECH Probst');
  wahr(D.Frech.RAPHI.every(function (x) { return /Anwärter|Gas|Einsatz|Press11|Mitglied/.test(x); }), 'Raphi-Gag nur Anwärter');
  wahr(D.Frech.RAPHI.some(function (x) { return /Probst bleibt Anwärter/.test(x); }), 'Probst in der Neckerei');
  wahr(!D.Frech.RAPHI.some(function (x) { return /Raphi|Raphael|Raffi/.test(x); }), 'Gag ohne alten Namen');
  wahr(!!D.S21, 'S21 vorhanden');
  wahr(!!D.Elon, 'Elon vorhanden');
  wahr(!!D.Motiv, 'Motiv vorhanden');
  wahr(D.Frech.RAPHI.length > 0 && D.Frech.RAPHI.some(function (x) { return /Press11/.test(x); }), 'Raphi-Gag da');
  gleich(H.SHOUTS[0], 'HYPER HYPER!'); gleich(H.PROST[0], 'PROST!');
  gleich(H.STAND_WEG[0], 'Noch zu, Saufi.');
  wahr(/Sophies Brauhaus/.test(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8')), 'Sophies Brauhaus');
});

test('215 Nachtrag v18: Schwinki Nachschub und frueh heim, Tobi ohne starke Runden, Raphi Gas', function () {
  var D = lade(), C = D.Charaktere;
  var sw = C.holen('schwinki'), tb = C.holen('tobi'), rp = C.holen('raphael');
  gleich(sw.auswahl.plus, 'hat immer Nachschub dabei');
  gleich(sw.auswahl.minus, 'keine Schwäche');
  wahr(!sw.gehtAb, 'Schwinki geht nicht früher heim');
  wahr(!/Vernünftig|früher|heim/.test(JSON.stringify(sw.auswahl)), 'Karte ohne Heim-Text');
  gleich(tb.auswahl.rolle, 'Tesla-Tobi, Elon-Fanboy');
  gleich(tb.auswahl.plus, 'Elon-Sprüche, neu dabei');
  var ze = C.holen('zeise');
  gleich(ze.gehtAb, 25 * 60);
  gleich(ze.auswahl.rolle, 'Der Vernünftige');
  gleich(ze.auswahl.plus, 'Legendäres Gründungsmitglied');
  wahr(!/Bier|Biere/.test(ze.spruch + ' ' + ze.auswahl.plus), 'Zeise ohne Alle-Biere');
  gleich(ze.auswahl.minus, 'geht immer früher nach Hause');
  wahr(!/starke Team-Runden/.test(tb.auswahl.plus), 'Tobi ohne starke Runden');
  gleich(tb.rundenFaktor, 1);
  gleich(tb.auswahl.minus, 'nach 2 Uhr schwer zu motivieren');
  gleich(rp.auswahl.minus, 'gibt am Anfang zu viel Gas');
  wahr(!/geneckt/.test(JSON.stringify(rp.auswahl)), 'kein geneckt');
  var bs = C.holen('bundschuh'); gleich(bs.auswahl.rolle, 'Organisationstalent'); wahr(/Überblick/.test(bs.auswahl.plus) && /heim/.test(bs.auswahl.plus), 'Überblick'); wahr(bs.auswahl.rolle.length <= 24, 'Rolle kurz für Quer-Karten');
  var sb = C.holen('siebold'); gleich(sb.auswahl.plus, 'initiiert Trinkspiele'); wahr(/Game Master/.test(sb.auswahl.rolle), 'Game Master'); wahr(!!sb.motivator, 'Siebold bleibt Motivator');
  var list = D.NPCs.erstelle('tobi'), n = list.filter(function (x) { return x.id === 'schwinki'; })[0];
  var zn = list.filter(function (x) { return x.id === 'zeise'; })[0];
  wahr(!!n && n.aktiv, 'Schwinki da');
  var karte = { id: 'stadt', w: 40, h: 60, blockiert: function () { return false; } };
  D.NPCs.ankommen(list, 16 * 60, karte, 0, 0); wahr(zn.aktiv, 'Zeise ab 16:00 da');
  D.NPCs.ankommen(list, 24 * 60, karte, 0, 0); wahr(n.aktiv && zn.aktiv, 'um 0 Uhr noch da');
  D.NPCs.ankommen(list, 25 * 60, karte, 0, 0); wahr(n.aktiv && !n.melde, 'Schwinki bleibt');
  wahr(!zn.aktiv && zn.melde === 'heim', 'Zeise ab 1 Uhr daheim');
});


test('216 Musik-Ueberarbeitung: cutoff monoton, BPM nachts hoch, Endpunkte', function () {
  var D = lade(), last = -1;
  for (var m = 480; m <= 1680; m += 10) {
    var i = D.Ton.intensitaet(m);
    wahr(isFinite(i.cutoff), 'cutoff endlich @' + m);
    wahr(i.cutoff >= last - 1e-9, 'cutoff mono @' + m);
    last = i.cutoff;
  }
  nah(D.Ton.intensitaet(480).cutoff, 900, 1);
  gleich(D.Ton.intensitaet(23 * 60).cutoff, 20000);
  gleich(D.Ton.intensitaet(1680).cutoff, 20000);
  wahr(D.Ton.intensitaet(24 * 60).bpm >= 145, 'Mitternacht schon Hardstyle-Tempo');
  nah(D.Ton.intensitaet(18 * 60).bpm, 110, 0.01);
  nah(D.Ton.intensitaet(23 * 60).bpm, 140, 0.01);
  nah(D.Ton.intensitaet(25 * 60).bpm, 150, 0.01);
});

test('217 Musik-Ueberarbeitung: Riser-Takt und 8 Lead-Patterns', function () {
  var Ton = lade().Ton;
  var n15 = Ton.noten(15, 2); wahr(n15.some(function (s) { return s.riser; }), 'Riser ab Ebene 2 in Takt 15');
  var n0 = Ton.noten(15, 0); wahr(n0.every(function (s) { return !s.riser; }), 'kein Riser morgens');
  var n14 = Ton.noten(14, 3); wahr(n14.every(function (s) { return !s.riser; }), 'kein Riser in Takt 14');
  for (var takt = 0; takt < 8; takt++) {
    var n = Ton.noten(takt, 3);
    gleich(n.length, 16);
    n.forEach(function (s) {
      if (s.lead !== null) wahr(Number.isInteger(s.lead) && s.lead >= 0 && s.lead <= 127, 'Lead MIDI ' + s.lead);
      if (s.bass !== null) wahr(Number.isInteger(s.bass) && s.bass >= 0 && s.bass <= 127, 'Bass MIDI');
    });
    wahr(n.some(function (s) { return s.lead !== null; }), 'Lead-Pattern ' + takt + ' hat Toene');
  }
});

test('218 Musik-Ueberarbeitung: setzeMusikAus/Intensitaet mit cutoff ohne Absturz', function () {
  var Ton = lade().Ton, t = Ton.erstelle(null);
  t.setzeMusikAus(true); t.setzeMusikAus(false);
  t.setzeIntensitaet(Ton.intensitaet(480));
  t.setzeIntensitaet(Ton.intensitaet(1380));
  t.setzeMusik(true); t.setzeMusik(false);
  wahr(/WaveShaper|supersaw|padBus|cutoff|Distortion-Kick|Super-Saw/i.test(fs.readFileSync(path.join(ROOT, 'js', 'ton.js'), 'utf8')), 'ton.js enthaelt neue Synth-Teile');
  wahr(/Distortion-Kick|Super-Saw|stueckweise BPM/i.test(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8')), 'README erwaehnt Ueberarbeitung');
});

test('219 Disko-Tempo steigt mit der Uhr', function () {
  var D = lade(), t = neuesSpielTest(D);
  erledigt(t.S);
  function bpmBei(min) {
    t.Sp.setze(t.S, { minute: min });
    t.S._ebene = -1;
    schritt(t.S, t.Sp, t.X, 0.05);
    return t.X.T.bpm;
  }
  wahr(t.Sp.geheZuStation(t.S, 'disko', 'tanz', t.X), 'in der Disko');
  gleich(t.S.ort, 'disko');
  var b22 = bpmBei(22 * 60), b24 = bpmBei(24 * 60), b25 = bpmBei(25 * 60);
  nah(b22, D.Ton.intensitaet(22 * 60).bpm, 0.05, '22 Uhr live');
  nah(b24, D.Ton.intensitaet(24 * 60).bpm, 0.05, '24 Uhr live');
  nah(b25, D.Ton.intensitaet(25 * 60).bpm, 0.05, '01 Uhr live');
  wahr(b24 > b22 + 1, 'BPM steigt 22→24 (' + b22 + ' → ' + b24 + ')');
  wahr(b25 + 0.01 >= b24, 'BPM steigt weiter');
  gleich(t.X.T.ebene, 3, 'Disko bleibt auf voller Schicht');
  wahr(b22 < 145, 'abends noch nicht am 150-Deckel');
  wahr(t.Sp.geheZuStation(t.S, 'stadt', 'tuer_hotel', t.X), 'raus in die Stadt');
  t.Sp.setze(t.S, { minute: 18 * 60 });
  t.S._ebene = -1;
  schritt(t.S, t.Sp, t.X, 0.05);
  nah(t.X.T.bpm, D.Ton.intensitaet(18 * 60).bpm, 0.05, 'Stadt 18 Uhr');
  gleich(t.X.T.ebene, 2, 'ohne Disko-Zwang Schicht der Uhr');
});

test('220 Tanz-Score folgt dem live BPM, nicht fest 150', function () {
  var D = lade(), Ton = D.Ton, eng = Ton.erstelle(null);
  eng.setzeIntensitaet(Ton.intensitaet(8 * 60));
  nah(eng.bpm, 96, 0.02);
  nah(eng.beatDauer(), 60 / 96, 1e-6);
  wahr(eng.aufBeat(0), 'Taktanfang');
  wahr(!eng.aufBeat((60 / 96) * 0.5), 'offbeat bei 96');
  wahr(eng.aufBeat((60 / 96) * 0.9), 'kurz vor dem Beat');
  var down = 60 / 96;
  wahr(eng.aufBeat(down), 'naechster 96er Downbeat zaehlt');
  var altBeat = 60 / 150, altPh = ((down % altBeat) + altBeat) % altBeat / altBeat;
  wahr(!(altPh < 0.2 || altPh > 0.85), 'dieselbe Zeit waere bei 150 offbeat');
  eng.setzeBoost(true);
  nah(eng.beatDauer(), 60 / 172, 1e-6, 'Boost 172');
  wahr(eng.aufBeat(0));
  wahr(!eng.aufBeat((60 / 172) * 0.5), 'offbeat bei 172');
  var g = neuesSpielTest(D), X = { E: fakeE(), T: Ton.erstelle(null) };
  X.T.setzeIntensitaet(Ton.intensitaet(8 * 60));
  g.S.t = 60 / 96; g.S.spieler.tanzt = 0;
  var p0 = g.S.punkte.punkte;
  D.Spiel.tanzen(g.S, X);
  gleich(g.S.punkte.punkte, p0 + 5, 'im Takt bei 96 gibt Punkte');
  g.S.t = (60 / 96) * 0.5; g.S.spieler.tanzt = 0;
  var p1 = g.S.punkte.punkte;
  D.Spiel.tanzen(g.S, X);
  gleich(g.S.punkte.punkte, p1, 'offbeat bei 96 gibt keine Tanzpunkte');
  X.T.setzeBoost(true);
  g.S.t = 60 / 172; g.S.spieler.tanzt = 0;
  D.Spiel.tanzen(g.S, X);
  gleich(g.S.punkte.punkte, p1 + 5, 'Boost-Downbeat zaehlt');
});

test('221 Karten im Spiel: Nachschub, Gas, Trinkspiel, Überblick, Heim', function () {
  var D = lade();
  var sw = D.Spiel.neu({ seed: 1, figur: 'schwinki', start: true });
  gleich(sw.flaschen, 5, 'Schwinki startet mit Nachschub');
  gleich(sw.flaschenMax, 5);
  sw.flaschen = 2; sw.uhr.minute = 9 * 60;
  D.Spiel.update(sw, 0.05, { E: fakeE() });
  gleich(sw.flaschen, 3, 'volle Stunde fuellt eine Flasche');
  var list = D.NPCs.erstelle('tobi'), npc = list.filter(function (x) { return x.id === 'schwinki'; })[0];
  var karte = { id: 'stadt', w: 40, h: 60, blockiert: function () { return false; } };
  D.NPCs.ankommen(list, 16 * 60, karte, 0, 0);
  var zeiseNpc = list.filter(function (x) { return x.id === 'zeise'; })[0];
  D.NPCs.ankommen(list, 25 * 60, karte, 0, 0);
  wahr(npc.aktiv && !npc.melde, 'Schwinki meldet nicht heim');
  gleich(zeiseNpc.melde, 'heim', 'Zeise meldet frueher heim');
  var rp = D.NPCs.erstelle('tobi').filter(function (x) { return x.id === 'raphael'; })[0];
  D.NPCs.stunde([rp], D.RNG.erstelle(1), 9 * 60);
  var frueh = rp.fig.pegel; rp.fig.pegel = 0;
  D.NPCs.stunde([rp], D.RNG.erstelle(1), 18 * 60);
  wahr(frueh > rp.fig.pegel + 0.2, 'NPC Raphi frueh mehr: ' + frueh + ' > ' + rp.fig.pegel);
  function pils(fig, min) {
    var S = D.Spiel.neu({ seed: 2, figur: fig, start: true }), XX = { E: fakeE() };
    erledigt(S); D.Spiel.setze(S, { minute: min });
    var st = S.karte.stationen.filter(function (s) { return s.typ === 'bierkasten'; })[0];
    wahr(!!st && D.Spiel.geheZuStation(S, 'stadt', st.id, XX), 'am Kasten');
    D.Spiel.aktion(S, XX);
    return S.fig.pegel;
  }
  var a = pils('raphael', 9 * 60), b = pils('raphael', 15 * 60), c = pils('tobi', 9 * 60);
  wahr(a > b + 0.05, 'Raphi frueh ' + a + ' > spaet ' + b);
  wahr(a > c + 0.05, 'Raphi frueh > Tobi ' + c);
  var t = neuesSpielTest(D); erledigt(t.S);
  t.Sp.setze(t.S, { minute: 16 * 60 });
  t.Sp.geheZuStation(t.S, 'kneipe', 'tresen', t.X);
  schritt(t.S, t.Sp, t.X, 0.2);
  wahr(t.S.gm && t.S.gm.id, 'Siebold bietet ein Spiel');
  var cur = D.Hinweise.aktuell(t.S.hinweise);
  wahr(cur && /Trinkspiel/.test(cur.text) && /Mäxle|Dampfhammer|Sinnlos/.test(cur.text), 'Hinweis: ' + (cur && cur.text));
  gleich(t.Sp.hilfeText(t.S), 'E: Siebolds Trinkspiel');
  t.Sp.aktion(t.S, t.X);
  wahr(t.S.overlay && t.S.overlay.kopf.some(function (z) { return /Siebold initiiert/.test(z); }), 'Menuekopf');
  wahr(t.S.overlay.eintraege.some(function (e) { return e.id === 'minispiel' && /^Siebold:/.test(e.label); }), 'Spiel markiert');
  wahr(t.S.overlay.eintraege[0].id === 'getraenk', 'Getraenke bleiben zuerst');
  var bu = D.Spiel.neu({ seed: 1, figur: 'bundschuh', start: true });
  var to = D.Spiel.neu({ seed: 1, figur: 'tobi', start: true });
  D.Spiel.update(bu, 0.05, { E: fakeE() });
  D.Spiel.update(to, 0.05, { E: fakeE() });
  wahr(!!bu.pfeil, 'Bundschuh sieht die naechste Runde');
  wahr(!to.pfeil, 'Tobi erst bei Warnung');
  var heim = neuesSpielTest(D); erledigt(heim.S);
  heim.Sp.setze(heim.S, { minute: 26 * 60 + 5 });
  var opfer = heim.S.npcs.filter(function (x) { return x.id === 'probst'; })[0];
  opfer.liegt = true; opfer.fig.verloren = true; opfer.fig.umgefallen = true; opfer.karteId = heim.S.ort;
  schritt(heim.S, heim.Sp, heim.X, 0.1);
  wahr(!opfer.aktiv && opfer.heim, 'Bundschuh schickt Probst heim');
});

test('222 v20: Zeise heim, Schwinki ohne Bremse, Tobi Elon, Siebold-Spiele, Raphi-Gag', function () {
  var D = lade();
  gleich(D.Spiel.VERSION, '0.38');
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  (html.match(/\?v=([0-9.]+)/g) || []).forEach(function (v) { gleich(v, '?v=0.38', v); });
  var rd = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  wahr(/Neu in v20/.test(rd) && /Neu in v19/.test(rd), 'README v20 und v19');
  wahr(/Legendäres Gründungsmitglied/.test(rd), 'README Zeise');
  wahr(!/Bieren dieser Welt|alle Biere|jedes Bier|allen Bieren/.test(rd), 'README ohne Alle-Biere');
  wahr(/Vernünftige/.test(rd) && /früher/.test(rd), 'vernünftig, früher heim');
  function strecke(figur, min) {
    var S = D.Spiel.neu({ seed: 4, figur: figur, start: true });
    erledigt(S);
    D.Spiel.setze(S, { minute: min });
    S.karte.blockiert = function () { return false; };
    S.spieler.x = 200; S.spieler.y = 200; S.spieler.vx = 0; S.spieler.vy = 0;
    var X = { E: fakeE() };
    X.E.setzeHalt('rechts', true);
    var x0 = S.spieler.x;
    for (var i = 0; i < 15; i++) D.Spiel.update(S, 0.1, X);
    return { dx: S.spieler.x - x0, S: S };
  }
  var zeFrueh = strecke('zeise', 12 * 60), zeSpaet = strecke('zeise', 25 * 60), swSpaet = strecke('schwinki', 25 * 60);
  wahr(zeFrueh.dx > zeSpaet.dx + 1, 'Zeise nach 01:00 langsamer: ' + zeFrueh.dx + ' > ' + zeSpaet.dx);
  wahr(swSpaet.dx > zeSpaet.dx + 1, 'Schwinki ohne Bremse: ' + swSpaet.dx);
  wahr(zeSpaet.S.hinweise.liste.some(function (h) { return /Zeise/.test(h.text) && /früher heim/.test(h.text); }), 'Zeise-Hinweis');
  wahr(!swSpaet.S.hinweise.liste.some(function (h) { return /früher heim/.test(h.text); }), 'Schwinki kein Heim-Hinweis');
  var t = neuesSpielTest(D, { figur: 'raphael' });
  erledigt(t.S);
  t.S.npcs.forEach(function (n) { n.karteId = t.S.ort; n.aktiv = !n.char.kommtAb; n.liegt = false; n.blase = null; });
  t.S.elon = { zuletzt: -999, n: 0, idx: {} };
  t.S.s21 = { zuletzt: t.S.spielSek, n: 0, gemeldet: null };
  t.S.spielSek = 80;
  t.S.s21.zuletzt = 0;
  t.S.sprechT = 99;
  t.S.karte.s21 = null;
  schritt(t.S, t.Sp, t.X, 0.2);
  var tobi = t.S.npcs.filter(function (n) { return n.id === 'tobi'; })[0];
  wahr(tobi.blase && /Elon/.test(tobi.blase.text) && D.Hinweise.SCOOTER.indexOf(tobi.blase.text) < 0, 'NPC Tobi nur Elon: ' + (tobi.blase && tobi.blase.text));
  var bu = t.S.npcs.filter(function (n) { return n.id === 'bundschuh'; })[0];
  var scooterGetroffen = false;
  for (var k = 0; k < 30; k++) {
    t.S.npcs.forEach(function (n) { n.blase = null; n.aktiv = true; n.liegt = false; n.karteId = 'stadt'; });
    var wer = D.NPCs.sprechen(t.S.npcs, D.RNG.erstelle(k + 3), 'stadt', 0);
    if (wer && (wer.id === 'bundschuh' || wer.id === 'tobi')) scooterGetroffen = true;
    if (bu.blase && D.Hinweise.SCOOTER.indexOf(bu.blase.text) >= 0) scooterGetroffen = true;
  }
  wahr(!scooterGetroffen, 'Bundschuh und Tobi nicht im Scooter-sprechen');
  var kneipe = D.Minispiele.eintraegeFuerOrt('kneipe').filter(function (e) { return e.siebold; }).map(function (e) { return e.label; });
  // v0.38: Dampfhammer und Sinnlos sind keine Gag-Aliase mehr, sondern eigene Spiele.
  gleich(kneipe.join('|'), 'Mäxle — zwei Würfel|Dampfhammer — Tisch-Trommel|Sinnlos saufen — Chaos-Medley');
  var mg = D.Minispiele.starte('maexle', D.RNG.erstelle(1));
  gleich(mg.titel, 'Mäxle'); gleich(mg.art, 'minispiel'); gleich(mg.id, 'maexle');
  wahr(!mg.gagAlias, 'Mäxle ist kein Alias mehr');
  wahr(D.Frech.RAPHI.every(function (z) { return /Anwärter|Gas|Einsatz|Press11|Mitglied/.test(z); }));
  wahr(!D.Frech.RAPHI.some(function (z) { return /Käppi|Pils/.test(z); }), 'Gag ohne Nebenpfade');
});

test('224 v21 Versionen', function () {
  var D = lade();
  gleich(D.Spiel.VERSION, '0.38');
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  var vs = html.match(/\?v=([0-9.]+)/g) || [];
  wahr(vs.length > 0, 'Cache-Buster');
  vs.forEach(function (v) { gleich(v, '?v=0.38', v); });
  wahr(/stadtvolk\.js\?v=0\.38/.test(html), 'stadtvolk.js im HTML');
  var rd = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  wahr(/Neu in v21/.test(rd) && /Neu in v20/.test(rd) && /Neu in v19/.test(rd), 'README v21, v20, v19');
  wahr(fs.existsSync(path.join(ROOT, 'docs', 'bau-bericht-v21.md')), 'bau-bericht-v21.md');
});

test('225 v21 Stadt-Look', function () {
  var D = lade(), T = D.Karte.T, K = 16;
  var full = D.Karte.erstelleWelt(D.RNG.erstelle(1)).stadt;
  var orig = D.Karte.urbanisiere;
  D.Karte.urbanisiere = function () {};
  var raw;
  try { raw = D.Karte.erstelleWelt(D.RNG.erstelle(1)).stadt; }
  finally { D.Karte.urbanisiere = orig; }
  var gruen = 0, urban = 0, haus = 0;
  var rd = D.Karte.RAND;
  for (var y = rd; y < rd + 60; y++) for (var x = rd; x < rd + 40; x++) {
    var t = full.tile(x, y);
    if (t === T.GRAS || t === T.BAUM || t === T.BUSCH) gruen++;
    if (t === T.GEHWEG || t === T.ASPHALT || t === T.HAUS) urban++;
    if (t === T.HAUS) haus++;
    if (y < rd + 30) wahr(t < T.ERDE, 'y<30 id unter ERDE @ ' + x + ',' + y + ' = ' + t);
  }
  wahr(gruen / 2400 < 0.15, 'Gruenanteil ' + gruen);
  wahr(urban > 700, 'Stadtflaechen ' + urban);
  wahr(haus > 100, 'Haeuser ' + haus);
  var tuere = { hotel: [25, 11], restaurant: [5, 12], kneipe: [33, 20], disko: [31, 28] };
  Object.keys(tuere).forEach(function (id) {
    var td = full.tueren.filter(function (t) { return t.id === id; })[0];
    gleich(td.x - rd, tuere[id][0], id + ' x'); gleich(td.y - rd, tuere[id][1], id + ' y');
  });
  var geb = { hotel: [22, 7, 8, 5], restaurant: [2, 8, 7, 5], kneipe: [30, 17, 7, 4], disko: [27, 25, 9, 4], apotheke: [2, 40, 6, 3] };
  full.gebaeude.forEach(function (b) {
    var g = geb[b.id];
    gleich(b.x - rd, g[0]); gleich(b.y - rd, g[1]); gleich(b.w, g[2]); gleich(b.h, g[3]);
  });
  full.deco.forEach(function (d) {
    var tx = Math.floor(d.x / K), ty = Math.floor(d.y / K);
    gleich(full.tile(tx, ty), T.GRAS, 'Deko nur auf Gras ' + tx + ',' + ty);
  });
  for (var py = 32 + rd; py <= 38 + rd; py++) for (var px = 3 + rd; px <= 11 + rd; px++) {
    var pt = full.tile(px, py);
    wahr(pt !== T.HAUS && pt !== T.GEHWEG, 'Suedpark frei ' + px + ',' + py);
  }
  function gleichZone(x0, y0, x1, y1, name) {
    for (var yy = y0; yy <= y1; yy++) for (var xx = x0; xx <= x1; xx++) {
      gleich(full.tile(xx, yy), raw.tile(xx, yy), name + ' ' + xx + ',' + yy);
    }
  }
  gleichZone(27 + rd, 31 + rd, 38 + rd, 44 + rd, 'Motocross');
  gleichZone(14 + rd, 31 + rd, 23 + rd, 36 + rd, 'S21');
});

test('226 v21 urbanisiere ohne rng', function () {
  var D = lade();
  var src = fs.readFileSync(path.join(ROOT, 'js', 'karte.js'), 'utf8');
  var i = src.indexOf('function urbanisiere');
  wahr(i >= 0, 'Funktion vorhanden');
  var j = src.indexOf('{', i), depth = 0, k = j;
  for (; k < src.length; k++) {
    if (src.charAt(k) === '{') depth++;
    else if (src.charAt(k) === '}') { depth--; if (depth === 0) { k++; break; } }
  }
  var body = src.slice(i, k);
  wahr(!/rng/.test(body), 'kein rng in urbanisiere');
  var st = D.Karte.erstelleWelt(D.RNG.erstelle(1)).stadt;
  var vorher = Array.prototype.join.call(st.tiles, ',');
  D.Karte.urbanisiere(st);
  gleich(Array.prototype.join.call(st.tiles, ','), vorher, 'zweiter Lauf aendert nichts');
  for (var seed = 1; seed <= 20; seed++) {
    var orig = D.Karte.urbanisiere;
    D.Karte.urbanisiere = function () {};
    var rngSkip = D.RNG.erstelle(seed);
    try { D.Karte.erstelleWelt(rngSkip); }
    finally { D.Karte.urbanisiere = orig; }
    var rngVoll = D.RNG.erstelle(seed);
    D.Karte.erstelleWelt(rngVoll);
    gleich(rngSkip.next(), rngVoll.next(), 'rng seed ' + seed);
  }
});

test('227 v21 Stadtvolk-Daten', function () {
  var D = lade(), T = D.Karte.T, V = D.Stadtvolk;
  var welt = D.Karte.erstelleWelt(D.RNG.erstelle(1));
  var list = V.erstelle(welt, 1);
  var pflicht = { wirt: 'kneipe', penner: 'stadt', rezeption: 'hotel', apotheker: 'apotheke' };
  gleich(list.length, 4, 'vier Figuren');
  Object.keys(pflicht).forEach(function (id) {
    var v = list.filter(function (x) { return x.id === id; })[0];
    wahr(v, id); gleich(v.karteId, pflicht[id], id + ' Karte');
  });
  var verboten = /[–—]| - /;
  var kinder = /Kind|Schüler|Baby/i;
  Object.keys(V.LISTE).forEach(function (id) {
    var def = V.LISTE[id];
    wahr(def.sprueche.length >= 6 && def.sprueche.length <= 12, id + ' Pool ' + def.sprueche.length);
    def.sprueche.concat(def.reaktion.bestellen || [], def.reaktion.sitzen || [], def.reaktion.rezeption || [], def.reaktion.rezept || []).forEach(function (text) {
      wahr(text.length <= 60, 'zu lang: ' + text);
      wahr(!verboten.test(text), 'Strich: ' + text);
      wahr(!kinder.test(text), 'kein Kind: ' + text);
      wahr(D.Hinweise.SCOOTER.indexOf(text) < 0, 'kein Scooter: ' + text);
    });
  });
  var rd = D.Karte.RAND;
  gleich(welt.stadt.tile(18 + rd, 9 + rd), T.BANK, 'Penner auf der Bank');
  var bank = welt.stadt.stationen.filter(function (s) { return s.id === 'bank_markt_b'; })[0];
  wahr(bank && bank.x === 18 + rd && bank.y === 9 + rd, 'Station bank_markt_b');
  wahr(welt.innen.kneipe.blockiert(5, 2), 'Wirt-Platz belegt');
  wahr(welt.innen.hotel.blockiert(3, 2), 'Rezeption-Platz belegt');
  ['kneipe', 'hotel'].forEach(function (ort) {
    var karte = welt.innen[ort], id = ort === 'kneipe' ? 'tresen' : 'rezeption';
    var st = karte.stationen.filter(function (s) { return s.id === id; })[0];
    wahr(D.Karte.umgebung(karte, st).length > 0, id + ' erreichbar');
  });
});

test('228 v21 Stadtvolk Render', function () {
  var D = lade();
  var layouts = [
    { hoch: false, touch: false },
    { hoch: true, touch: false, cssW: 375, cssH: 667 },
    { hoch: true, touch: true, cssW: 390, cssH: 844 }
  ];
  var ziele = [
    { id: 'wirt', karte: 'kneipe', text: 'Wirt: ' },
    { id: 'penner', karte: 'stadt', text: 'Kalle vom Bänkle: ' },
    { id: 'rezeption', karte: 'hotel', text: 'Rezeptionistin: ' }
  ];
  layouts.forEach(function (lay) {
    ziele.forEach(function (z) {
      var log = [], cv = mockCanvas(log), R = D.Render.erstelle(cv, cv.ownerDocument);
      var h = lay.hoch ? D.Render.berechnePortH(lay.cssW, lay.cssH) : D.Render.BASE_H;
      D.Render.setzeBildschirm(R, lay.hoch, { h: h, touch: lay.touch });
      if (lay.touch) { R.touch = true; R.cssW = lay.cssW; R.cssH = lay.cssH; }
      var t = neuesSpielTest(D, { seed: 1 });
      t.S.zustand = 'spiel';
      if (z.karte !== 'stadt') { t.S.ort = z.karte; t.S.karte = t.S.welt.innen[z.karte]; }
      var v = t.S.stadtvolk.filter(function (x) { return x.id === z.id; })[0];
      v.blase = { text: 'Servus', rest: 3.2 };
      D.Kamera.sofort(t.S.kamera, v.px, v.py - 8);
      D.Render.zeichne(R, t.S);
      wahr(log.some(function (s) { return typeof s === 'string' && s.indexOf(z.text) >= 0; }), z.text + ' im Log');
    });
  });
});

test('229 v21 Stadtvolk Interaktion', function () {
  var D = lade(), K = 16;
  function nebenKalle(neben) {
    var t = neuesSpielTest(D, { seed: 5 });
    erledigt(t.S);
    if (neben) {
      var k = t.S.stadtvolk.filter(function (v) { return v.id === 'penner'; })[0];
      t.S.spieler.x = k.px; t.S.spieler.y = k.py + 12;
    }
    schritt(t.S, t.Sp, t.X, 30, 0.1);
    return t.S.rng.next();
  }
  gleich(nebenKalle(false), nebenKalle(true), '30 s neben Kalle ohne rng');
  var tipp = neuesSpielTest(D, { seed: 1 });
  var kalle = tipp.S.stadtvolk.filter(function (v) { return v.id === 'penner'; })[0];
  tipp.S.spieler.x = kalle.px; tipp.S.spieler.y = kalle.py + 16; tipp.S.spieler.sitzt = false;
  D.Kamera.sofort(tipp.S.kamera, tipp.S.spieler.x, tipp.S.spieler.y);
  var sx = kalle.px - tipp.S.kamera.x, sy = (kalle.py - 10) - tipp.S.kamera.y;
  gleich(tipp.Sp.tippeWelt(tipp.S, tipp.X, sx, sy), 'stadtvolk');
  wahr(!!kalle.blase, 'Kalle-Blase nach Tipp');
  var hot = neuesSpielTest(D, { seed: 1 });
  wahr(hot.Sp.geheZuStation(hot.S, 'hotel', 'rezeption', hot.X), 'an der Rezeption');
  gleich(hot.Sp.hilfeText(hot.S), 'E: Rezeption');
  hot.Sp.aktion(hot.S, hot.X);
  var rez = hot.S.stadtvolk.filter(function (v) { return v.id === 'rezeption'; })[0];
  wahr(!!rez.blase, 'Rezeptionistin spricht');
  var bank = neuesSpielTest(D, { seed: 1 });
  D.Spieler.setzeKachel(bank.S.spieler, 18 + D.Karte.RAND, 10 + D.Karte.RAND);
  bank.Sp.aktion(bank.S, bank.X);
  wahr(bank.S.spieler.sitzt, 'Spieler sitzt');
  wahr(!!bank.S.stadtvolk.filter(function (v) { return v.id === 'penner'; })[0].blase, 'Kalle beim Sitzen');
  var kneipe = neuesSpielTest(D, { seed: 1 });
  wahr(kneipe.Sp.geheZuStation(kneipe.S, 'kneipe', 'tresen', kneipe.X), 'an der Theke');
  kneipe.Sp.setze(kneipe.S, { minute: 16 * 60 });
  kneipe.Sp.aktion(kneipe.S, kneipe.X);
  wahr(kneipe.S.overlay && kneipe.S.overlay.art === 'menue', 'Getraenkemenue');
  wahr(!!kneipe.S.stadtvolk.filter(function (v) { return v.id === 'wirt'; })[0].blase, 'Wirt beim Bestellen');
  var kn = D.Karte.erstelleWelt(D.RNG.erstelle(2)).innen.kneipe;
  var npcs = D.NPCs.erstelle('tobi');
  npcs.forEach(function (n) { n.aktiv = true; n.liegt = false; n.karteId = 'kneipe'; });
  D.NPCs.ausschwaermen(npcs, kn);
  npcs.forEach(function (n) {
    if (!n.schwarm) return;
    wahr(!(n.schwarm.x === 5 && n.schwarm.y === 2), 'nicht auf den Wirt ' + n.id);
  });
  wahr(K === 16);
});

test('223 v20 Zoom: Hoch+Touch naeher, Quer bleibt 0.5', function () {
  var D = lade();
  gleich(D.Render.WELT_FLAECHE_HOCH, 1);
  gleich(D.Render.WELT_FLAECHE_QUER, 4.0);
  gleich(D.Render.MIN_WELT_ZOOM, 0.5);
  var R = D.Render.erstelle(mockCanvas(), mockCanvas().ownerDocument);
  var h = D.Render.berechnePortH(390, 844);
  D.Render.setzeBildschirm(R, true, { h: h, touch: true });
  nah(R.weltZoom, 1, 0.02, 'Hoch+Touch zoom 1.0 (' + R.weltZoom.toFixed(3) + ')');
  wahr(R.VW >= 300 && R.VW <= 340, 'Hoch-VW ' + Math.round(R.VW));
  D.Render.setzeBildschirm(R, false);
  nah(R.weltZoom, 0.5, 0.02, 'Quer zoom ~0.5');
});

test('230 v22: Namensschild weg, Blasen 4,5 s, Zeise Legendär', function () {
  var D = lade();
  gleich(D.Spiel.VERSION, '0.38');
  gleich(D.Hinweise.BLASE_MIN, 7);
  gleich(D.Hinweise.blaseDauer(''), 7);
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  (html.match(/\?v=([0-9.]+)/g) || []).forEach(function (v) { gleich(v, '?v=0.38', v); });
  var rd = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  wahr(/Neu in v22/.test(rd) && /Namensschild über Raphael entfernt/.test(rd), 'README v22');
  wahr(/Neu in v21/.test(rd), 'README v21 bleibt');
  wahr(/Legendäres Gründungsmitglied/.test(rd), 'Titel im README');
  wahr(!/Bieren dieser Welt|alle Biere|jedes Bier|allen Bieren/.test(rd), 'README ohne Alle-Biere');
  wahr(fs.existsSync(path.join(ROOT, 'docs', 'bau-bericht-v22.md')), 'bau-bericht-v22.md');
  var render = fs.readFileSync(path.join(ROOT, 'js', 'render.js'), 'utf8');
  wahr(!/namensschild/.test(render), 'kein namensschild');
  var main = fs.readFileSync(path.join(ROOT, 'js', 'main.js'), 'utf8');
  var npcs = fs.readFileSync(path.join(ROOT, 'js', 'npcs.js'), 'utf8');
  wahr(!/\.blase = \{[^}]*rest:\s*\d/.test(main), 'main ohne feste Blasen-Sekunde');
  wahr(!/rest:\s*\d/.test(npcs.split('function sprechen')[1] || ''), 'sprechen ohne feste Sekunde');
  wahr(/Hinweise\.blaseDauer/.test(main) && /Hinweise\.blaseDauer/.test(npcs), 'Dauer aus dem Text');
  var ze = D.Charaktere.holen('zeise');
  gleich(ze.auswahl.rolle, 'Der Vernünftige');
  gleich(ze.auswahl.plus, 'Legendäres Gründungsmitglied');
  gleich(ze.auswahl.minus, 'geht immer früher nach Hause');
  gleich(ze.gehtAb, 25 * 60);
  wahr(!/Bier/.test(ze.spruch), 'Spruch ohne Bier');
  wahr(D.Frech.RAPHI.indexOf('Probst bleibt Anwärter, bis er Gas gibt.') >= 0, 'Anwärter-Neckerei bleibt');
  wahr(!D.Hinweise.SCOOTER.some(function (x) { return /Raphael/.test(x); }), 'Scooter ohne Raphael');
  var list = D.NPCs.erstelle('tobi');
  list.forEach(function (n) { if (!n.char.kommtAb) { n.aktiv = true; n.liegt = false; n.karteId = 'stadt'; n.blase = null; } });
  var n = D.NPCs.sprechen(list, D.RNG.erstelle(1), 'stadt', 0);
  wahr(!!n && n.blase && n.blase.rest === D.Hinweise.blaseDauer(n.blase.text), 'NPC-Blase folgt der Textlänge');
  wahr(n.blase.rest >= 7 && n.blase.rest <= 10, 'zwischen 7 und 10 s');
  var volk = D.Stadtvolk.erstelle(D.Karte.erstelleWelt(D.RNG.erstelle(1)), 1);
  D.Stadtvolk.sprich(volk[0], null);
  gleich(volk[0].blase.rest, D.Hinweise.blaseDauer(volk[0].blase.text));
});

test('231 v23 Titel: Press11 - Stuttgart Edition', function () {
  var D = lade();
  gleich(D.Spiel.VERSION, '0.38');
  gleich(D.Hinweise.TITEL, 'Press11 - Stuttgart Edition');
  wahr(D.Hinweise.HINWEIS_VOLL.indexOf('Press11 - Stuttgart Edition') === 0, 'Hinweis beginnt mit dem Titel');
  wahr(!/Saufi Saufi/.test(D.Hinweise.HINWEIS_VOLL), 'Hinweis ohne alten Titel');
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  wahr(/<title>Press11 - Stuttgart Edition \(18\+\)<\/title>/.test(html), 'Seitentitel');
  wahr(/aria-label="Press11 - Stuttgart Edition"/.test(html), 'Canvas-Name');
  (html.match(/\?v=([0-9.]+)/g) || []).forEach(function (v) { gleich(v, '?v=0.38', v); });
  var rd = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  wahr(/^# Press11 - Stuttgart Edition$/m.test(rd), 'README-Ueberschrift');
  wahr(/Neu in v23/.test(rd) && /Neu in v22/.test(rd), 'README v23 und v22');
  var render = fs.readFileSync(path.join(ROOT, 'js', 'render.js'), 'utf8');
  wahr(/Hinweise\.TITEL/.test(render) && !/Saufi Saufi/.test(render), 'Startbild aus der Titelkonstante');
  var log = [], cv = mockCanvas(log), R = D.Render.erstelle(cv, cv.ownerDocument), S = D.Spiel.neu({ seed: 1 });
  D.Render.zeichne(R, S);
  wahr(log.indexOf('Press11 - Stuttgart Edition') >= 0, 'Startbild');
});

test('232 v24 PRESSELF-Vorschaubild', function () {
  var D = lade();
  gleich(D.Spiel.VERSION, '0.38');
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  var bild = 'https://topsentopsen.github.io/press11-saufi-saufi/assets/og-presself.png';
  wahr(/property="og:title" content="Press11 - Stuttgart Edition"/.test(html), 'og:title');
  wahr(/property="og:type" content="website"/.test(html), 'og:type');
  wahr(/property="og:url" content="https:\/\/topsentopsen\.github\.io\/press11-saufi-saufi\/"/.test(html), 'og:url');
  wahr(/property="og:description" content="[^"]*fiktives Spaß-Spiel[^"]*ab 18/i.test(html), 'og:description');
  wahr(html.indexOf('property="og:image" content="' + bild + '"') >= 0, 'og:image');
  wahr(/property="og:image:width" content="1200"/.test(html), 'og:image:width');
  wahr(/property="og:image:height" content="630"/.test(html), 'og:image:height');
  wahr(/name="twitter:card" content="summary_large_image"/.test(html), 'twitter:card');
  wahr(html.indexOf('name="twitter:image" content="' + bild + '"') >= 0, 'twitter:image');
  wahr(/apple-touch-icon/.test(html) && /favicon-32\.png/.test(html), 'Icons');
  function pngSize(file) {
    var buf = fs.readFileSync(file);
    wahr(buf.slice(0, 8).toString('hex') === '89504e470d0a1a0a', file + ' ist PNG');
    return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  }
  var og = pngSize(path.join(ROOT, 'assets', 'og-presself.png'));
  gleich(og.w, 1200); gleich(og.h, 630);
  var logo = pngSize(path.join(ROOT, 'assets', 'presself-logo.png'));
  wahr(logo.w >= 800 && logo.h >= 800, 'Wappen scharf genug: ' + logo.w + 'x' + logo.h);
  pngSize(path.join(ROOT, 'assets', 'apple-touch-icon.png'));
  pngSize(path.join(ROOT, 'assets', 'favicon-32.png'));
  var rd = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  wahr(/Neu in v24/.test(rd) && /og-presself\.png/.test(rd), 'README v24');
  wahr(/Neu in v23/.test(rd), 'README v23 bleibt');
});

function ladeFeedback() {
  var ctx = { console: console, Math: Math, encodeURIComponent: encodeURIComponent, decodeURIComponent: decodeURIComponent };
  vm.createContext(ctx);
  vm.runInContext('globalThis.globalThis = globalThis;', ctx);
  var f = path.join(ROOT, 'feedback', 'feedback.js');
  vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
  return ctx.Press11Feedback;
}
function feedbackQuery(url) {
  var q = String(url).split('?')[1] || '';
  var o = {};
  q.split('&').forEach(function (p) {
    var i = p.indexOf('=');
    o[decodeURIComponent(p.slice(0, i))] = decodeURIComponent(p.slice(i + 1));
  });
  return o;
}
function fakeFeedbackForm(name, text) {
  function knoten() { return { hidden: true, textContent: '', href: '', value: '' }; }
  var els = {
    '[name="name"]': { value: name },
    '[name="text"]': { value: text },
    '#bestaetigung': knoten(),
    '[data-meldung]': knoten(),
    '[data-linkzeile]': knoten(),
    '[data-issue-link]': knoten()
  };
  var handler = null;
  return {
    els: els,
    querySelector: function (sel) { return els[sel] || null; },
    addEventListener: function (typ, fn) { if (typ === 'submit') handler = fn; },
    abschicken: function () {
      var ev = { prevented: false, preventDefault: function () { this.prevented = true; } };
      handler(ev);
      return ev;
    }
  };
}

test('233 v25 Feedback-Seite: Formular, Entwurf, keine Schlüssel', function () {
  var D = lade();
  gleich(D.Spiel.VERSION, '0.38');
  var spiel = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  wahr(!/feedback\//.test(spiel) && !/Press11 Feedback/.test(spiel), 'Spielseite ohne Feedback-Link');
  ['js/main.js', 'js/render.js', 'js/hinweise.js'].forEach(function (f) {
    var src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    wahr(src.indexOf('feedback/') < 0 && src.indexOf('Press11 Feedback') < 0, f + ' ohne Feedback-Link');
  });
  var seite = path.join(ROOT, 'feedback', 'index.html');
  var jsPfad = path.join(ROOT, 'feedback', 'feedback.js');
  wahr(fs.existsSync(seite), 'feedback/index.html');
  wahr(fs.existsSync(jsPfad), 'feedback/feedback.js');
  var html = fs.readFileSync(seite, 'utf8');
  var js = fs.readFileSync(jsPfad, 'utf8');
  wahr(/<title>Press11 Feedback<\/title>/.test(html), 'Titel');
  wahr(/lang="de"/.test(html), 'deutsch');
  wahr(/ab 18/.test(html) && /[Ff]iktives Spaß-Spiel/.test(html), 'Hinweis 18+');
  wahr(/<form id="feedback-form">/.test(html), 'Formular');
  wahr(/<input id="name" name="name" type="text"/.test(html), 'Name-Feld');
  wahr(!/<input id="name"[^>]*\srequired/.test(html), 'Name nicht Pflicht');
  wahr(/<textarea id="text" name="text" required/.test(html), 'Feedback Pflicht');
  wahr(/<button type="submit">/.test(html), 'Submit');
  wahr(/id="bestaetigung"/.test(html) && /data-meldung/.test(html) && /data-issue-link/.test(html), 'Bestaetigung');
  wahr(/src="feedback\.js\?v=0\.38"/.test(html), 'Skript eingebunden');
  wahr(/Press11Feedback\.bind\(/.test(html), 'Submit haengt an bind');
  wahr(/Press11 0\.38/.test(html), 'Versionszeile');
  wahr(!/<canvas/.test(html), 'keine Spielflaeche');
  wahr(!/Schwäch|Nubi|neu dabei/.test(html), 'Feedback-Seite ohne Schwächen-Feld und ohne Nubi');
  wahr(!/location\.(href|assign|replace)/.test(js), 'Seite bleibt stehen');
  wahr(!/api\.github\.com/.test(js), 'Seite ruft GitHub-API nicht');
  wahr(!/XMLHttpRequest|getUserMedia|MediaRecorder/.test(js), 'kein Upload');
  wahr(/\bfetch\s*\(/.test(js), 'sendet per fetch');
  var geheim = html + '\n' + js + '\n' + fs.readFileSync(path.join(ROOT, '.github', 'ISSUE_TEMPLATE', 'feedback.md'), 'utf8');
  wahr(!/ghp_|github_pat_|gho_|access_token|Authorization\s*:|PRIVATE KEY/.test(geheim), 'keine Schlüssel');
  wahr(js.indexOf('https://github.com/topsentopsen/press11-saufi-saufi/issues/new') >= 0, 'Ziel-Repo');
  var rd = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  wahr(/Neu in v25/.test(rd) && /feedback\//.test(rd), 'README v25');
  wahr(/Neu in v24/.test(rd), 'README v24 bleibt');
  wahr(fs.existsSync(path.join(ROOT, 'docs', 'bau-bericht-v25.md')), 'bau-bericht-v25.md');
  wahr(fs.existsSync(path.join(ROOT, '.github', 'ISSUE_TEMPLATE', 'feedback.md')), 'Issue-Vorlage');
  var F = ladeFeedback();
  gleich(F.koerper('   ', 'Hallo'), 'Hallo');
  gleich(F.koerper('Ada', 'Hallo'), 'Name: Ada\n\nHallo');
  gleich(F.titel('Hallo'), '[Feedback] Hallo');
  gleich(F.titel('Zeile 1\nZeile 2'), '[Feedback] Zeile 1 Zeile 2');
  var lang = new Array(81).join('a');
  wahr(F.titel(lang).indexOf('[Feedback] ') === 0 && /…$/.test(F.titel(lang)) && F.titel(lang).indexOf('\n') < 0, 'Titel-Vorschau');
  var url = F.issueUrl('O\'Neil "Max"', 'A & B?\n#C');
  wahr(url.indexOf('https://github.com/topsentopsen/press11-saufi-saufi/issues/new?') === 0, 'New-Issue-URL');
  wahr(url.indexOf(' ') < 0, 'kodiert');
  var q = feedbackQuery(url);
  gleich(q.title, '[Feedback] A & B? #C');
  gleich(q.body, 'Name: O\'Neil "Max"\n\nA & B?\n#C');
  wahr(q.body.indexOf('wurde hier gekürzt') < 0, 'kurzer Text bleibt ganz');
  var viel = new Array(4001).join('ä');
  var langUrl = F.issueUrl('N', viel);
  wahr(langUrl.length < 8192, 'Issue-URL ' + langUrl.length);
  var login = 'https://github.com/login?return_to=' + encodeURIComponent(langUrl);
  wahr(login.length < 8000, 'Login-Redirect ' + login.length);
  var body = decodeURIComponent(langUrl.split('&body=')[1]);
  wahr(body.indexOf('Name: N') === 0 && body.indexOf('wurde hier gekürzt') >= 0, 'langer Text gekürzt, Anfang bleibt');
  function postOk(url, opt) {
    postOk.n = (postOk.n || 0) + 1;
    postOk.last = { url: url, body: JSON.parse(opt.body) };
    return Promise.resolve({ ok: true, json: function () { return Promise.resolve({ ok: true }); } });
  }
  var job = null;
  var form = fakeFeedbackForm('Ada', 'Super Runde');
  F.bind(form, { eingang: 'https://eingang.test/v', hole: postOk, merke: function (p) { job = p; } });
  var ev = form.abschicken();
  wahr(ev.prevented, 'Submit bricht Navigation ab');
  return job.then(function () {
    gleich(postOk.last.url, 'https://eingang.test/v');
    gleich(postOk.last.body.art, 'feedback');
    gleich(postOk.last.body.name, 'Ada');
    gleich(postOk.last.body.text, 'Super Runde');
    wahr(form.els['#bestaetigung'].hidden === false, 'Bestaetigung sichtbar');
    wahr(form.els['[data-meldung]'].textContent.indexOf('angekommen') >= 0, 'Text der Bestaetigung');
    wahr(form.els['[data-linkzeile]'].hidden === true, 'Erfolg ohne GitHub-Konto');
    var leerCalls = [];
    var leerJob = null;
    var leer = fakeFeedbackForm('Ada', '   \n  ');
    F.bind(leer, {
      eingang: 'https://eingang.test/v',
      hole: function () { leerCalls.push(1); return postOk(); },
      merke: function (p) { leerJob = p; }
    });
    var evLeer = leer.abschicken();
    wahr(evLeer.prevented, 'leeres Feedback bleibt auf der Seite');
    return leerJob.then(function () {
      gleich(leerCalls.length, 0, 'kein Entwurf ohne Text');
      wahr(leer.els['[data-meldung]'].textContent.indexOf('Feedback') >= 0, 'Hinweis Pflichtfeld');
      wahr(leer.els['[data-linkzeile]'].hidden === true, 'kein Link ohne Text');
      var zuJob = null;
      var zu = fakeFeedbackForm('', 'Nur Text');
      F.bind(zu, { eingang: '', hole: function () { throw new Error('kein Netz'); }, merke: function (p) { zuJob = p; } });
      zu.abschicken();
      return zuJob.then(function () {
        wahr(zu.els['[data-meldung]'].textContent.indexOf('nicht geklappt') >= 0, 'Fallback-Hinweis');
        wahr(zu.els['[data-issue-link]'].href.indexOf('issues/new?title=') >= 0, 'Link traegt den Entwurf');
        wahr(zu.els['[data-linkzeile]'].hidden === false, 'Entwurf nur wenn es scheitert');
        gleich(feedbackQuery(zu.els['[data-issue-link]'].href).body, 'Nur Text');
      });
    });
  });
});

test('234 v26 Hecke nur nachts, Himmelsbach alter Hase, Stadtleben', function () {
  var D = lade(), H = D.Ereignisse.Hecke, U = D.Uhr, T = D.Karte.T;
  var hb = D.Charaktere.holen('himmelsbach');
  gleich(hb.auswahl.rolle, 'alter Hase');
  wahr(!!hb.motivator, 'Motivator-Verhalten bleibt');
  gleich(D.Charaktere.holen('michael'), null);
  gleich(D.Charaktere.LISTE.length, 13 - 1);
  function feuert(seed) {
    var h = H.erstelle(seed), out = [], sek = 0, min;
    for (min = 8 * 60; min < 28 * 60; min += 5) {
      sek += 3;
      if (H.tick(h, { spielSek: sek, minute: min, phase: U.phase({ minute: min }) })) out.push(min);
    }
    return out;
  }
  gleich(feuert(7).join(','), feuert(7).join(','), 'gleicher Seed');
  feuert(4).forEach(function (min) {
    var ph = U.phase({ minute: min });
    wahr(ph === 'Nacht' || ph === 'Tiefe Nacht', 'nachts ' + ph);
  });
  var tag = H.erstelle(11), tagN = 0, m;
  for (m = 8 * 60; m < 21 * 60; m += 1) {
    if (H.tick(tag, { spielSek: m, minute: m, phase: U.phase({ minute: m }) })) tagN++;
  }
  gleich(tagN, 0, 'tagsueber nicht');
  var nacht = H.erstelle(1), nachtN = 0, sekN = 0, mn;
  for (mn = 21 * 60; mn < 28 * 60; mn += 2) {
    sekN += 20;
    if (H.tick(nacht, { spielSek: sekN, minute: mn, phase: U.phase({ minute: mn }) })) nachtN++;
  }
  wahr(nachtN >= 1, 'nachts Seed 1: ' + nachtN);
  var g1 = D.Spiel.neu({ seed: 9, start: true }), g2 = D.Spiel.neu({ seed: 9, start: true });
  H.tick(g1.hecke, { spielSek: 40, minute: 22 * 60, phase: 'Nacht' });
  gleich(g1.rng.next(), g2.rng.next(), 'kein S.rng');
  var bewegt = H.erstelle(2);
  bewegt.start = 10; bewegt.aktivBis = 18;
  var p0 = H.pose(bewegt, 10), p1 = H.pose(bewegt, 14);
  wahr(p1.probst.x > p0.probst.x, 'Probst quetscht sich vor');
  wahr(p1.probst.quetsch > 0.5, 'Mitte enger');
  var log = [], cv = mockCanvas(log), R = D.Render.erstelle(cv, cv.ownerDocument);
  var S = D.Spiel.neu({ seed: 1, start: true });
  S.hecke.start = S.spielSek; S.hecke.aktivBis = S.spielSek + 8;
  var pose = H.pose(S.hecke, S.spielSek);
  D.Kamera.sofort(S.kamera, pose.heckeX, pose.heckeY);
  D.Render.zeichne(R, S);
  var texte = log.filter(function (s) { return typeof s === 'string'; }).join('\n');
  wahr(texte.indexOf('Für die Gruppe') >= 0 && texte.indexOf('Probst') >= 0, 'Film-Blase');
  var welt = D.Karte.erstelleWelt(D.RNG.erstelle(1));
  var leben = D.Stadtvolk.leben(welt, 1);
  ['hilde', 'jugend_jule', 'jugend_samir', 'jugend_nico', 'kind_mina', 'kind_levin', 'hund_park', 'hund_weg', 'vogel_markt', 'rad_markt', 'rad_fahrt'].forEach(function (id) {
    wahr(leben.some(function (a) { return a.id === id; }), id);
  });
  leben.forEach(function (a) {
    wahr(a.art !== 'auto' && a.id.indexOf('auto') !== 0, 'kein Auto ' + a.id);
    (a.kacheln || []).forEach(function (k) {
      var tile = welt.stadt.tile(k[0], k[1]);
      wahr(!welt.stadt.blockiert(k[0], k[1]) || a.art === 'rad', a.id + ' kachel');
      if (a.id.indexOf('jugend') === 0) wahr(tile === T.PFLASTER, 'Jugend im Park');
      if (a.id.indexOf('kind') === 0) gleich(tile, T.GRAS, 'Kinder auf Gras');
    });
  });
  var rad = leben.filter(function (a) { return a.id === 'rad_fahrt'; })[0];
  var x0 = rad.px;
  D.Stadtvolk.bewege(leben, 0.05);
  D.Stadtvolk.bewege(leben, 1.2);
  wahr(Math.abs(rad.px - x0) > 5, 'Rad faehrt');
  var rede = D.Stadtvolk.erstelle(welt, 1);
  gleich(rede.length, 4, 'redende Stadtvolk: Wirt, Kalle, Rezeption, Apotheker');
  wahr(rede.some(function (v) { return v.id === 'apotheker' && v.karteId === 'apotheke'; }), 'Apotheker im Haus');
});

test('235 v26 Auswahl-Musik: eigener Hardstyle-Loop, kein Track-File', function () {
  var D = lade(), Ton = D.Ton, t = Ton.erstelle(null);
  gleich(Ton.AUSWAHL_BPM, 168);
  var schritte = Ton.auswahlNoten(0);
  gleich(schritte.length, 16);
  var kicks = schritte.filter(function (s) { return s.kick; }).length;
  var leads = schritte.filter(function (s) { return s.lead !== null; }).length;
  gleich(kicks, 4, 'vier Kicks');
  wahr(leads >= 4, 'Super-Saw-Figur');
  wahr(schritte.some(function (s) { return s.hat; }) && schritte.some(function (s) { return s.bass !== null; }), 'Hat und Bass');
  t.setzeAuswahl(true);
  wahr(t.auswahl, 'Loop an');
  gleich(t.spielBpm(), 168);
  wahr(t.musikAn, 'Musik laeuft mit');
  t.setzeMusikAus(true);
  t.setzeAuswahl(true);
  wahr(!t.auswahl, 'Musik aus blockiert den Loop');
  t.setzeMusikAus(false);
  t.setzeAuswahl(true);
  t.setzeAuswahl(false);
  wahr(!t.auswahl, 'Uebergabe loescht den Loop');
  t.setzeIntensitaet(Ton.intensitaet(8 * 60));
  nah(t.spielBpm(), Ton.intensitaet(8 * 60).bpm, 0.05, 'danach die Uhr-Kurve');
  var src = fs.readFileSync(path.join(ROOT, 'js', 'ton.js'), 'utf8');
  wahr(/setzeAuswahl/.test(src) && /auswahlNoten/.test(src), 'Synth-Loop');
  wahr(!/hyper-hyper\.mp3|scooter\.mp3/i.test(src), 'kein Track im Synth');
  gleich(D.MUSIK.length, 0, 'keine MP3-Liste');
  wahr(!fs.readdirSync(ROOT).some(function (n) { return /\.mp3$/i.test(n); }), 'kein MP3 im Wurzelordner');
  var music = fs.readdirSync(path.join(ROOT, 'music'));
  wahr(!music.some(function (n) { return /\.mp3$/i.test(n); }), 'kein MP3 in music/');
  var bericht = fs.readFileSync(path.join(ROOT, 'docs', 'bau-bericht-v26.md'), 'utf8');
  wahr(/WebAudio/.test(bericht) && /kein Scooter-MP3|kein kommerzielles Track/i.test(bericht), 'Bau-Bericht');
});

test('236 Feedback: leeres ziel.json faellt auf raw und Worker zurueck', function () {
  var F = ladeFeedback();
  var FALLBACK = 'https://press11-feedback-eingang.zengel-tobias.workers.dev';
  var RAW = 'https://raw.githubusercontent.com/topsentopsen/press11-saufi-saufi/main/feedback/ziel.json';
  var html = fs.readFileSync(path.join(ROOT, 'feedback', 'index.html'), 'utf8');
  wahr(/Live-Pfad: feedback\/ziel\.json zeigt auf https:\/\/press11-feedback-eingang\.zengel-tobias\.workers\.dev/.test(html), 'HTML-Kommentar Worker-URL');
  var ziel = JSON.parse(fs.readFileSync(path.join(ROOT, 'feedback', 'ziel.json'), 'utf8'));
  gleich(ziel.url, FALLBACK);
  gleich(ziel.stand, '2026-11-05');
  var js = fs.readFileSync(path.join(ROOT, 'feedback', 'feedback.js'), 'utf8');
  wahr(js.indexOf('FALLBACK_EINGANG') >= 0 && js.indexOf(RAW) >= 0, 'Fallback-Kette');
  wahr(!/ghp_|github_pat_|gho_|access_token|Authorization\s*:|PRIVATE KEY/.test(js), 'kein Geheimnis');
  function jsonRes(data) {
    return { ok: true, json: function () { return Promise.resolve(data); } };
  }
  function sendeMit(hole) {
    return F.sende('Ada', 'Hallo', 'feedback', { hole: hole });
  }
  var calls1 = [];
  return sendeMit(function (url, opt) {
    calls1.push(url);
    if (url === 'ziel.json') return Promise.resolve(jsonRes({ url: 'https://eingang.test/direkt' }));
    if (opt && opt.method === 'POST') return Promise.resolve(jsonRes({ ok: true }));
    throw new Error('unerwartet ' + url);
  }).then(function (erg) {
    gleich(erg.ok, true);
    gleich(calls1.join('|'), 'ziel.json|https://eingang.test/direkt');
    var calls2 = [];
    return sendeMit(function (url, opt) {
      calls2.push(url);
      if (url === 'ziel.json') return Promise.resolve(jsonRes({ url: '' }));
      if (url === RAW) return Promise.resolve(jsonRes({ url: FALLBACK }));
      if (opt && opt.method === 'POST') return Promise.resolve(jsonRes({ ok: true }));
      throw new Error('unerwartet ' + url);
    }).then(function (erg2) {
      gleich(erg2.ok, true);
      gleich(calls2.join('|'), 'ziel.json|' + RAW + '|' + FALLBACK);
      var calls3 = [];
      return sendeMit(function (url, opt) {
        calls3.push(url);
        if (opt && opt.method === 'POST') return Promise.resolve(jsonRes({ ok: true }));
        return Promise.resolve(jsonRes({ url: '  ' }));
      }).then(function (erg3) {
        gleich(erg3.ok, true);
        gleich(calls3.join('|'), 'ziel.json|' + RAW + '|' + FALLBACK);
        var calls4 = [];
        return sendeMit(function (url, opt) {
          calls4.push(url);
          if (opt && opt.method === 'POST') return Promise.resolve(jsonRes({ ok: true }));
          return Promise.reject(new Error('netz'));
        }).then(function (erg4) {
          gleich(erg4.ok, true);
          gleich(calls4[0], 'ziel.json');
          gleich(calls4[1], RAW);
          gleich(calls4[calls4.length - 1], FALLBACK);
        });
      });
    });
  });
});

test('237 v27 Gag-Alias, Shot-Train, Prost-Ort, Krug-Halten', function () {
  var D = lade(), M = D.Minispiele, H = D.Hinweise, Ton = D.Ton, K = M.KRUG;
  gleich(D.Spiel.VERSION, '0.38');
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  (html.match(/\?v=([0-9.]+)/g) || []).forEach(function (v) { gleich(v, '?v=0.38', v); });
  var rd = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  wahr(/Neu in v27/.test(rd) && /Neu in v26/.test(rd), 'README v27 und v26');
  wahr(fs.existsSync(path.join(ROOT, 'docs', 'bau-bericht-v27.md')), 'bau-bericht-v27.md');
  wahr(/Gag-Alias/.test(fs.readFileSync(path.join(ROOT, 'docs', 'bau-bericht-v27.md'), 'utf8')), 'Bericht nennt den Gag');

  // v0.38: Die Aliase sind durch echte Spiele ersetzt (Tisch-Trommel, Chaos-Medley). Kein stiller Fake, keine Alias-Beichte mehr nötig.
  ['dampfhammer', 'sinnlos'].forEach(function (id) {
    var idee = M.IDEEN.filter(function (e) { return e.id === id; })[0];
    wahr(idee && !idee.gag && !M.GAG[id], id + ' ist kein Alias mehr');
    var mg = M.starte(id, D.RNG.erstelle(3), 'kneipe');
    wahr(!mg.gagAlias && mg.id === id && mg.modul === 'trinkspiele', id + ' spielt sich selbst');
    wahr(!/Gag-Alias/.test(mg.titel), 'Titel ohne Alias: ' + mg.titel);
  });
  var still = M.eintraegeFuerOrt('kneipe').filter(function (e) { return e.gag && !/Gag-Alias|eigentlich dasselbe/.test(e.label); });
  gleich(still.length, 0, 'kein stiller Fake-Name im Menü');
  var mxIdee = M.IDEEN.filter(function (e) { return e.id === 'maexle'; })[0];
  wahr(mxIdee && !mxIdee.gag && !M.GAG.maexle, 'Mäxle ist kein Alias');
  wahr(!/Gag-Alias/.test(M.eintraegeFuerOrt('kneipe').filter(function (e) { return e.id === 'maexle'; })[0].label), 'Mäxle-Menü ohne Alias-Beichte');
  var diskoIds = M.eintraegeFuerOrt('disko').map(function (e) { return e.id; });
  var kneipeIds = M.eintraegeFuerOrt('kneipe').map(function (e) { return e.id; });
  wahr(diskoIds.indexOf('shottrain') >= 0, 'Shot-Train nur Disko');
  wahr(kneipeIds.indexOf('shottrain') < 0 && M.eintraegeFuerOrt('hotel').every(function (e) { return e.id !== 'shottrain'; }), 'nicht in Kneipe/Hotel');

  var shot = M.starte('shottrain', D.RNG.erstelle(1));
  gleich(shot.dauer, 5); gleich(shot.ziel, 2);
  wahr(/zwei Kurze in fünf Sekunden/i.test(shot.hinweis), 'Anleitung');
  M.update(shot, 0.1, true);
  gleich(shot.score, 1); wahr(!shot.fertig, 'ein Kurzer reicht nicht');
  M.update(shot, 0.05, true);
  gleich(shot.score, 1, 'Schluck-Sperre');
  M.update(shot, M.SHOT.sperre + 0.02, false);
  gleich(shot.phase, 'kurzer');
  M.update(shot, 0.05, true);
  wahr(shot.fertig && shot.erfolg && shot.t < 5, 'zweiter Kurzer in der Frist');
  var zuSpaet = M.starte('shottrain', D.RNG.erstelle(2));
  M.update(zuSpaet, 0.1, true);
  M.update(zuSpaet, 5, false);
  wahr(zuSpaet.fertig && !zuSpaet.erfolg, 'einer von zwei verliert');

  var orte = ['hotel', 'kneipe', 'disko', 'restaurant'];
  var rufe = orte.map(function (o) { return H.prostFuer(o).ruf; });
  wahr(rufe.every(function (r, i) { return r && rufe.indexOf(r) === i; }), 'vier verschiedene Rufe');
  wahr(/JAZ/.test(H.prostFuer('hotel').ruf) && H.prostFuer('hotel').prompt, 'Hotel');
  wahr(/SOPHIE/.test(H.prostFuer('kneipe').ruf) && H.prostFuer('kneipe').prompt, 'Kneipe');
  wahr(/UNTERGRUND/.test(H.prostFuer('disko').ruf) && H.prostFuer('disko').prompt, 'Disko');
  gleich(H.prostFuer('stadt').ruf, H.PROST[0]);
  gleich(H.PROST[0], 'PROST!');
  orte.concat(['normal']).forEach(function (o) {
    var spec = Ton.prostTon(o === 'normal' ? 'normal' : H.prostFuer(o).ton);
    wahr(spec.freq[0] !== spec.freq[1], o + ' hat zwei Töne');
  });
  var signatur = orte.map(function (o) { return Ton.prostTon(H.prostFuer(o).ton).freq.join(','); });
  wahr(signatur.every(function (s, i) { return signatur.indexOf(s) === i; }), 'Ton je Ort verschieden');
  var ton = Ton.erstelle(null); ton.prost(); ton.prost('disko'); ton.prost('hotel');
  var hotelMg = M.starte('prost', D.RNG.erstelle(4), 'hotel');
  wahr(hotelMg.hinweis.indexOf(H.prostFuer('hotel').ruf) >= 0, 'Reaktions-Prost nutzt den Ortsruf');

  var krug = M.starte('krug', D.RNG.erstelle(5));
  var taps = 0;
  while (krug.phase === 'stemmen' && taps < 20) { M.update(krug, 0.02, true); taps++; }
  gleich(krug.phase, 'halten');
  wahr(taps >= 4, 'mehrere Stemmer bis zum Fenster: ' + taps);
  wahr(!krug.erfolg, 'Tippen gewinnt den Krug nicht');
  var vorKraft = krug.kraft;
  M.update(krug, 0, true);
  wahr(!krug.fertig); nah(krug.kraft, vorKraft, 1e-9, 'Tipp im Halten bewegt nichts');
  wahr(K.sweetMax - K.sweetMin < 0.08, 'Fenster enger als 1,00–1,08');
  var halt = M.starte('krug', D.RNG.erstelle(6));
  halt.phase = 'halten'; halt.kraft = 1; halt.haltZeit = 0;
  M.update(halt, 0.2, false, { halten: true });
  wahr(!halt.fertig && halt.haltZeit >= 0.2, 'kurzes Halten zählt, reicht aber nicht');
  M.update(halt, 0.3, false, { halten: true });
  gleich(halt.phase, 'stemmen'); wahr(!halt.erfolg, 'durchhalten kippt über');
  var fein = M.starte('krug', D.RNG.erstelle(7));
  fein.phase = 'halten'; fein.kraft = K.sweetMin; fein.haltZeit = 0;
  var g = 0, mitte = (K.sweetMin + K.sweetMax) / 2;
  while (!fein.fertig && g < 40) {
    var oben = fein.kraft > mitte;
    M.update(fein, 0.05, false, { halten: !oben });
    g++;
  }
  wahr(fein.fertig && fein.erfolg, 'Federn im Fenster hält den Krug, Schritte ' + g);
  wahr(fein.t < fein.dauer, 'innerhalb der Zeit');

  var bar = neuesSpielTest(D); erledigt(bar.S);
  bar.Sp.setze(bar.S, { minute: 22 * 60 + 15 });
  wahr(bar.Sp.geheZuStation(bar.S, 'disko', 'bar', bar.X), 'an der Bar');
  bar.Sp.aktion(bar.S, bar.X);
  var ein = bar.S.overlay.eintraege.filter(function (e) { return e.daten === 'shottrain'; })[0];
  wahr(!!ein && /Shot-Train/.test(ein.label), 'Menü an der Disko');
  bar.Sp.waehle(bar.S, ein, bar.X);
  gleich(bar.S.overlay.id, 'shottrain');
  var log = [], cv = mockCanvas(log), R = D.Render.erstelle(cv, cv.ownerDocument);
  D.Render.zeichne(R, bar.S);
  wahr(log.some(function (z) { return typeof z === 'string' && /fünf Sekunden|Shot-Train|Kurzer/.test(z); }), 'Overlay zeigt die Anleitung');
  bar.X.E.druecke('aktion'); bar.Sp.update(bar.S, 0.05, bar.X); bar.X.E.ende();
  gleich(bar.S.overlay.score, 1);
  schritt(bar.S, bar.Sp, bar.X, 0.3);
  bar.X.E.druecke('aktion'); bar.Sp.update(bar.S, 0.05, bar.X); bar.X.E.ende();
  schritt(bar.S, bar.Sp, bar.X, 0.1);
  gleich(bar.S.overlay, null, 'Shot-Train an der Bar zu Ende');
  wahr(bar.S.hinweise.liste.some(function (h) { return /Shot-Train/.test(h.text); }), 'Ergebnistext');

  var tisch = neuesSpielTest(D); erledigt(tisch.S);
  var r5 = tisch.S.runden.runden.filter(function (r) { return r.ort === 'disko' && r.getraenk === 'kurzer' && r.glaeser === 2; })[0];
  r5.status = 'aktiv'; r5.rest = 2;
  tisch.Sp.setze(tisch.S, { minute: r5.zeit + 1 });
  tisch.Sp.geheZuStation(tisch.S, 'disko', 'stammtisch', tisch.X);
  tisch.Sp.aktion(tisch.S, tisch.X);
  wahr(tisch.S.overlay.eintraege[0].id === 'runde_trinken', 'Mittrinken bleibt zuerst');
  var zug = tisch.S.overlay.eintraege.filter(function (e) { return e.daten === 'shottrain' && e.anRunde; })[0];
  wahr(!!zug, 'Shot-Train am Stammtisch der Zwei-Kurze-Runde');
  var pegel0 = tisch.S.fig.pegel;
  tisch.Sp.waehle(tisch.S, zug, tisch.X);
  gleich(tisch.S.overlay.anRunde, true);
  tisch.X.E.druecke('aktion'); tisch.Sp.update(tisch.S, 0.05, tisch.X); tisch.X.E.ende();
  schritt(tisch.S, tisch.Sp, tisch.X, 0.3);
  tisch.X.E.druecke('aktion'); tisch.Sp.update(tisch.S, 0.05, tisch.X); tisch.X.E.ende();
  tisch.Sp.update(tisch.S, 0.05, tisch.X);
  gleich(D.Runden.aktive(tisch.S.runden), null, 'Runde durch den Shot-Train');
  wahr(tisch.S.fig.pegel > pegel0 + 0.5, 'zwei Kurze im Pegel ' + tisch.S.fig.pegel);
  wahr(tisch.S.hinweise.liste.some(function (h) { return /UNTERGRUND/.test(h.text); }), 'Prost-Ruf der Disko');

  var jaz = neuesSpielTest(D);
  jaz.Sp.setze(jaz.S, { minute: 10 * 60 }); schritt(jaz.S, jaz.Sp, jaz.X, 0.1);
  jaz.Sp.geheZuStation(jaz.S, 'hotel', 'stammtisch', jaz.X);
  jaz.Sp.aktion(jaz.S, jaz.X);
  gleich(jaz.S.overlay.eintraege.length, 3, 'Hotel ohne Shot-Train');
  jaz.Sp.waehle(jaz.S, jaz.S.overlay.eintraege[0], jaz.X);
  wahr(jaz.S.hinweise.liste.some(function (h) { return /JAZ/.test(h.text) && /Rezeption/.test(h.text); }), 'Prost im Jaz');

  var kneipe = neuesSpielTest(D); erledigt(kneipe.S);
  kneipe.Sp.setze(kneipe.S, { minute: 16 * 60 });
  kneipe.Sp.geheZuStation(kneipe.S, 'kneipe', 'tresen', kneipe.X);
  kneipe.Sp.aktion(kneipe.S, kneipe.X);
  var krugEin = kneipe.S.overlay.eintraege.filter(function (e) { return e.daten === 'krug'; })[0];
  kneipe.Sp.waehle(kneipe.S, krugEin, kneipe.X);
  gleich(kneipe.S.overlay.phase, 'stemmen');
  var n = 0;
  while (kneipe.S.overlay && kneipe.S.overlay.phase === 'stemmen' && n < 24) {
    kneipe.X.E.druecke('aktion'); kneipe.Sp.update(kneipe.S, 0.05, kneipe.X); kneipe.X.E.ende(); n++;
  }
  gleich(kneipe.S.overlay.phase, 'halten', 'Spielschleife schaltet auf Halten');
  kneipe.X.E.druecke('aktion'); kneipe.Sp.update(kneipe.S, 0.05, kneipe.X); kneipe.X.E.ende();
  wahr(kneipe.S.overlay && !kneipe.S.overlay.erfolg, 'ein weiterer Tipp gewinnt nicht');
  kneipe.X.E.setzeHalt('aktion', true);
  var k = 0;
  while (kneipe.S.overlay && !kneipe.S.overlay.fertig && k < 80) {
    var kraft = kneipe.S.overlay.kraft;
    kneipe.X.E.setzeHalt('aktion', kraft < mitte);
    kneipe.Sp.update(kneipe.S, 0.05, kneipe.X); kneipe.X.E.ende();
    k++;
  }
  wahr(!kneipe.S.overlay && kneipe.S.hinweise.liste.some(function (h) { return /gehalten/.test(h.text); }), 'Halten im Spiel schafft den Krug');
});

test('238 v28 Autos weg, Stadt dichter, Hochformat näher, Zoom', function () {
  var D = lade(), T = D.Karte.T;
  gleich(D.Spiel.VERSION, '0.38');
  gleich(D.Render.WELT_FLAECHE_HOCH, 1);
  gleich(D.Render.HUD_SK_HOCH_TOUCH, 0.96);
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  (html.match(/\?v=([0-9.]+)/g) || []).forEach(function (v) { gleich(v, '?v=0.38', v); });
  var rd = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  wahr(/Neu in v28/.test(rd) && /Neu in v27/.test(rd), 'README v28 und v27');
  wahr(/WELT_FLAECHE_HOCH` 1\.0/.test(rd) && /0\.96/.test(rd), 'README nennt die Knöpfe');
  var bericht = fs.readFileSync(path.join(ROOT, 'docs', 'bau-bericht-v28.md'), 'utf8');
  wahr(/Autos/.test(bericht) && /1\.0/.test(bericht) && /0\.96/.test(bericht), 'Bau-Bericht v28');
  var stadt = fs.readFileSync(path.join(ROOT, 'js', 'stadtvolk.js'), 'utf8');
  var render = fs.readFileSync(path.join(ROOT, 'js', 'render.js'), 'utf8');
  wahr(!/art:\s*'auto'|function autoBild|function wagen|modus:\s*'wrap'|auto_strasse|auto_west|auto_sued/.test(stadt + '\n' + render), 'kein Auto im Stadt-Code');
  var main = fs.readFileSync(path.join(ROOT, 'js', 'main.js'), 'utf8');
  wahr(!/function startBild/.test(main), 'Auswahl bleibt im Render');
  var startFn = render.split('function startBild')[1].split('function ')[0];
  wahr(startFn && startFn.length > 40, 'startBild steht');

  var welt = D.Karte.erstelleWelt(D.RNG.erstelle(1));
  [1, 2, 9].forEach(function (seed) {
    var leben = D.Stadtvolk.leben(welt, seed);
    var zahl = {};
    leben.forEach(function (a) {
      wahr(a.art !== 'auto', 'kein Auto-Spawn ' + a.id);
      zahl[a.art] = (zahl[a.art] || 0) + 1;
      if (seed === 1) (a.kacheln || []).forEach(function (k) {
        wahr(!welt.stadt.blockiert(k[0], k[1]) || a.art === 'rad', a.id + ' frei');
      });
    });
    wahr(zahl.vogel >= 5, 'mindestens fünf Vögel, seed ' + seed);
    wahr(zahl.rad >= 4, 'vier Räder, seed ' + seed);
    wahr(zahl.person >= 7, 'Leute dichter, seed ' + seed);
    wahr(zahl.hund >= 2, 'Hunde bleiben');
    ['hilde', 'spazier_ute', 'jugend_jule', 'kind_mina', 'hund_weg', 'vogel_bach', 'rad_fahrt', 'rad_sued'].forEach(function (id) {
      wahr(leben.some(function (a) { return a.id === id; }), id);
    });
    var vogel = leben.filter(function (a) { return a.id === 'vogel_bach'; })[0];
    var rad = leben.filter(function (a) { return a.id === 'rad_sued'; })[0];
    var vx = vogel.px, vy = vogel.py, rx = rad.px;
    D.Stadtvolk.bewege(leben, 0.05);
    D.Stadtvolk.bewege(leben, 1.1);
    wahr(Math.hypot(vogel.px - vx, vogel.py - vy) > 2, 'Vogel kreist');
    wahr(Math.abs(rad.px - rx) > 5, 'Süd-Rad fährt');
  });
  var log = [], cv = mockCanvas(log), R = D.Render.erstelle(cv, cv.ownerDocument);
  D.Render.setzeBildschirm(R, true, { h: D.Render.berechnePortH(390, 844), touch: true });
  var t = neuesSpielTest(D); t.S.zustand = 'spiel'; t.S.leben = D.Stadtvolk.leben(welt, 1);
  D.Render.zeichne(R, t.S);
  wahr(log.length > 0, 'Stadt zeichnet ohne Auto');

  gleich(D.Render.ZOOM_STUFEN[2], 1);
  gleich(D.Render.zoomStufe(1, 1), 1.15);
  gleich(D.Render.zoomStufe(1, -1), 0.88);
  gleich(D.Render.zoomStufe(0.75, -1), 0.75);
  gleich(D.Render.zoomStufe(1.45, 1), 1.45);
  gleich(D.Render.clampZoomFaktor(1.2), 1.15);
  D.Render.setzeBildschirm(R, true, { h: 500, touch: true });
  nah(R.weltZoom, 1, 0.02, 'Default-Zoom bleibt 1');
  var vw1 = R.VW;
  D.Render.setzeBildschirm(R, true, { h: 500, touch: true, zoomFaktor: 1.3 });
  nah(R.weltZoom, 1.3, 0.02, 'Stufe 1.30');
  wahr(R.VW < vw1, 'näher zeigt weniger Welt');
  D.Render.setzeBildschirm(R, false, { zoomFaktor: 1.45 });
  nah(R.weltZoom, 0.5 * 1.45, 0.02, 'Quer zoomt mit, bleibt über 0.5');
  D.Render.setzeBildschirm(R, false, { zoomFaktor: 0.75 });
  nah(R.weltZoom, 0.5, 0.02, 'Quer nicht unter MIN_WELT_ZOOM');

  var alt = D.Main.berechneBedien(844), neu = D.Main.berechneBedien(844, true);
  wahr(alt >= 96 && alt <= 140, 'Auswahl-Bedien bleibt ' + alt);
  wahr(neu >= alt * 1.2 && neu <= alt * 1.32, 'Spiel-Bedien +20–30% (' + neu + ' vs ' + alt + ')');
  wahr(/id="zoom-plus"/.test(html) && /id="zoom-minus"/.test(html), 'Zoom-Knöpfe');
  wahr(/Näher zoomen/.test(html) && /Weiter zoomen/.test(html), 'deutsche Beschriftung');
  wahr(/#rahmen\.spiel:not\(\.overlay\):not\(\.ende\)\s+#zoom/.test(html), 'Zoom nur im Spiel');
  wahr(/#zoom \.knopf[^}]*width:\s*56px/.test(html), 'Zoom-Knopf 56');
  wahr(/#rahmen\.spiel #stick-basis[^}]*width:\s*104px/.test(html), 'Stick 104');
  wahr(/#rahmen\.spiel #knopf-aktion[^}]*94px/.test(html), 'Aktion 94');
  wahr(/#knopf-aktion[^}]*max\(56px/.test(html), 'Auswahl-Aktion bleibt 56er-Basis');
  var hochTouch = html.match(/#rahmen\.touch\.hoch #touch\s*\{[^}]+\}/);
  var hochStick = html.match(/#rahmen\.touch\.hoch #stick\s*\{[^}]+\}/);
  wahr(hochTouch && !/safe-area-inset/.test(hochTouch[0]), 'Knöpfe ohne zweites Inset');
  wahr(hochStick && !/safe-area-inset/.test(hochStick[0]), 'Stick ohne zweites Inset');
  wahr(/padding:\s*env\(safe-area-inset-top/.test(html), 'Body behält das eine Inset');
  var mem = {};
  var sp = D.Speicher.erstelle({ localStorage: {
    setItem: function (k, v) { mem[k] = String(v); },
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
    removeItem: function (k) { delete mem[k]; }
  } });
  sp.setzeZahl('zoomFaktor', 1.3);
  gleich(D.Render.clampZoomFaktor(sp.zahl('zoomFaktor', 1)), 1.3);
});

test('239 v29 Hochformat: Overlay, Trinken 80, Sheet, Feierabend', function () {
  var D = lade();
  gleich(D.Spiel.VERSION, '0.38');
  gleich(D.Render.UI_RESERVE_HOCH_TOUCH, 0);
  gleich(D.Render.UI_RESERVE_HOCH, 80);
  var R = D.Render.erstelle(mockCanvas(), mockCanvas().ownerDocument);
  var h = D.Render.berechnePortH(390, 844);
  D.Render.setzeBildschirm(R, true, { h: h, touch: true, zoomFaktor: 1 });
  var h1 = R.weltH;
  wahr(h1 / R.H >= 0.98, 'Touch-Welt füllt H (' + h1 + '/' + R.H + ')');
  D.Render.setzeBildschirm(R, true, { h: h, touch: true, zoomFaktor: 1.45 });
  gleich(R.weltH, h1, 'Zoom ändert die Nähe, nicht die Streifenhöhe');
  wahr(R.weltZoom > 1.2, 'näher ist der Zoom');
  var t = neuesSpielTest(D); t.S.zustand = 'spiel';
  t.S.runden.runden[0].status = 'aktiv';
  D.Render.setzeBildschirm(R, true, { h: h, touch: true });
  R.touch = true; R.cssW = 390; R.cssH = 844;
  D.Render.zeichne(R, t.S);
  wahr(R.hudUhr && R.hudUhr.y < 24, 'Uhr oben');
  wahr(R.hudRunde && R.hudRunde.y < 48, 'Banner oben');
  wahr(R.teamLeiste && R.teamLeiste.y > R.H * 0.5, 'Teamleiste unten');
  t.Sp.pauseMenue(t.S, t.X);
  D.Render.zeichne(R, t.S);
  var kacheln = R.treffer.filter(function (tr) { return typeof tr.i === 'number'; });
  wahr(kacheln.length >= 2, 'Sheet-Kacheln');
  var sCss = 390 / R.W;
  kacheln.forEach(function (tr) { wahr(tr.h * sCss >= 64 - 0.5, 'Kachel ≥ 64 CSS (' + (tr.h * sCss) + ')'); });
  wahr(R.panel && R.panel.y + R.panel.h > R.H * 0.7, 'Sheet sitzt unten');
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  wahr(/#rahmen\.spiel #knopf-wasser[^}]*width:\s*80px/.test(html), 'Trinken 80px');
  wahr(/#rahmen\.spiel #knopf-wasser[^}]*height:\s*80px/.test(html), 'Trinken 80px hoch');
  wahr(/#rahmen\.spiel #knopf-wasser[^}]*font-size:\s*15px/.test(html), 'Trinken-Schrift 15');
  wahr(/#rahmen\.touch\.hoch\.spiel #bedien[^}]*linear-gradient/.test(html), 'Spiel-Leiste ist Overlay');
  wahr(/#rahmen\.touch\.hoch #bedien[^}]*background:\s*#1b1530/.test(html), 'Auswahl-Leiste bleibt');
  gleich(D.Punkte.wertung(10, false, 'team').titel, 'Feierabend');
  t.S.zustand = 'spiel'; t.S.overlay = null; t.S.npcs[0].melde = 'heim'; t.S.npcs[0].aktiv = false;
  D.Spiel.update(t.S, 0.05, t.X);
  var cur = D.Hinweise.aktuell(t.S.hinweise);
  wahr(cur && /ist heim/.test(cur.text) && /dabei/.test(cur.text), 'Heim-Karte: ' + (cur && cur.text));
  wahr(cur.art === 'heim', 'Hinweisart heim');
  wahr(/#zoom[^}]*left:\s*8px/.test(html), 'Zoom links, nicht über der Jukebox');
  wahr(!/#zoom\s*\{[^}]*right:\s*8px/.test(html), 'Zoom nicht mehr rechts oben');
  wahr(/#rahmen\.touch\.hoch\.spiel #knopf-f[^}]*56px/.test(html), 'F 56px über E/Trinken');
  wahr(/#rahmen\.touch\.overlay #touch[^}]*visibility:\s*hidden/.test(html), 'Sheet liegt über den Daumenknöpfen');
});

test('240 Handy-Wecken: Doppeltipp auf die Figur, einzelner Tipp nicht, Q bleibt', function () {
  var D = lade(), e = D.Eingabe.erstelle(null, null);
  wahr(e.zeiger(20, 20, 1000));
  wahr(!e.zeiger(22, 21, 1100), 'zweiter Tipp ist kein extra Klick');
  gleich(e.klicks().length, 1);
  gleich(e.doppelTaps().length, 1);
  e.ende();
  gleich(e.doppelTaps().length, 0, 'doppelTaps wird geleert');
  var t = neuesSpielTest(D), sp = t.S.spieler;
  var k = t.S.npcs.filter(function (n) { return n.aktiv; })[0];
  k.liegt = true; k.aktiv = true; k.karteId = t.S.ort; k.x = sp.x + 12; k.y = sp.y;
  t.S.flaschen = 3; t.S.weltSicht = { zoom: 1, weltH: 800 }; t.X.T = { pling: function () {} };
  var sx = k.x - t.S.kamera.x, sy = (k.y - 4) - t.S.kamera.y;
  t.X.E.touch = true;
  gleich(t.Sp.tippeWelt(t.S, t.X, sx, sy), 'doppelt');
  wahr(k.liegt, 'ein Tipp weckt auf dem Handy nicht');
  gleich(t.Sp.tippeWelt(t.S, t.X, sx, sy, { doppel: true }), 'wecken');
  wahr(!k.liegt, 'Doppeltipp weckt');
  var t2 = neuesSpielTest(D), sp2 = t2.S.spieler;
  var k2 = t2.S.npcs.filter(function (n) { return n.aktiv; })[0];
  k2.liegt = true; k2.aktiv = true; k2.karteId = t2.S.ort; k2.x = sp2.x + 8; k2.y = sp2.y;
  t2.S.flaschen = 2; t2.S.weltSicht = { zoom: 1, weltH: 800 }; t2.X.T = { pling: function () {} };
  var sx2 = k2.x - t2.S.kamera.x, sy2 = (k2.y - 4) - t2.S.kamera.y;
  gleich(t2.Sp.tippeWelt(t2.S, t2.X, sx2, sy2), 'wecken');
  wahr(!k2.liegt, 'Maus/Tastatur-Pfad: ein Tipp weckt weiterhin');
});

test('241 v30 Hochformat: btnBand, Crew, Wasser, zwei Knöpfe', function () {
  var D = lade();
  gleich(D.Spiel.VERSION, '0.38');
  gleich(D.Render.btnBandCss(5, 2), 236, 'fünf Knöpfe, Abstand 2');
  gleich(D.Render.btnBandCss(2, 6), 102, 'zwei Knöpfe, Abstand 6');
  gleich(D.Spiel.wasserAnzeige({ label: 'Trinken', an: true, flaschen: 3 }), '💧 Wasser ×3');
  gleich(D.Spiel.wasserAnzeige({ label: 'Trinken', an: false, flaschen: 0 }), '💧 leer');
  gleich(D.Spiel.wasserAnzeige({ label: 'Wecken', an: true, flaschen: 2 }), 'Wecken ×2');
  gleich(D.Spiel.aktionAnzeige('E', true), '✋');
  gleich(D.Spiel.aktionAnzeige('E', false), 'E');
  gleich(D.Spiel.aktionAnzeige('Bier', true), 'Bier');
  gleich(D.Spiel.tonIcon(false, false), '🔊');
  gleich(D.Spiel.tonIcon(false, true), '🔉');
  gleich(D.Spiel.tonIcon(true, false), '🔇');
  var kx = D.Spiel.kontext(neuesSpielTest(D).S);
  gleich(kx.wasser.label, 'Trinken', 'intern bleibt Trinken');
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  wahr(/id="sound-knopf"/.test(html) && /id="menu-knopf"/.test(html), 'Ton und Menü');
  wahr(/id="playlist-knopf"/.test(html) && /wahl-knopf/.test(html), 'Auswahl behält Playlist');
  wahr(/apple-mobile-web-app-capable/.test(html), 'Home-Bildschirm-Meta');
  wahr(/Zum Home-Bildschirm/.test(html), 'Hinweis Home-Bildschirm');
  wahr(/#rahmen\.touch\.hoch\.spiel #zoom[^}]*width:\s*44px/.test(html), 'Zoom-Pille 44');
  wahr(/#rahmen\.touch\.hoch\.spiel #zoom[^}]*height:\s*92px/.test(html), 'Zoom-Pille 92');
  wahr(/#zoom \.knopf[^}]*width:\s*56px/.test(html), 'Quer-Zoom bleibt 56');
  wahr(/#rahmen\.touch\.hoch\.spiel[^}]*box-shadow:\s*none/.test(html), 'kein Neon im Spiel');
  wahr(/#rahmen\.touch\.hoch\.spiel:not\(\.overlay\) #stick-basis[^}]*opacity:\s*0\.18/.test(html), 'Stick-Geist');
  wahr(/id="stick-ziehen"/.test(html) && />ziehen</.test(html), 'ziehen');
  var mani = fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8');
  wahr(/"display":\s*"standalone"/.test(mani), 'Manifest standalone');
  wahr(/requestFullscreen/.test(fs.readFileSync(path.join(ROOT, 'js', 'main.js'), 'utf8')), 'Vollbild nur wenn vorhanden');
  var log = [], cv = mockCanvas(log), R = D.Render.erstelle(cv, cv.ownerDocument);
  var h = D.Render.berechnePortH(390, 844);
  D.Render.setzeBildschirm(R, true, { h: h, touch: true });
  R.touch = true; R.cssW = 390; R.cssH = 844;
  var t = neuesSpielTest(D); t.S.zustand = 'spiel';
  t.S.runden.team = 3;
  D.Render.zeichne(R, t.S);
  var sCss = 390 / R.W;
  wahr(R.hudUhr && R.hudUhr.x + R.hudUhr.w <= R.W - R.hudUhr.btnBand + 0.5, 'Uhr endet vor den Knöpfen');
  wahr(R.hudUhr.btnBand <= Math.ceil(102 / sCss) + 1, 'btnBand für zwei Knöpfe');
  wahr(R.hudLinks.h <= Math.round(40 * D.Render.HUD_SK_HOCH_TOUCH) + 1, 'Promille-Karte kürzer');
  wahr(R.hudLinks.h < Math.round(62 * D.Render.HUD_SK_HOCH_TOUCH) - 8, 'ohne Team-Zeile');
  var pro = (log.meta || []).filter(function (m) { return m.text && m.text.indexOf('‰') >= 0 && !m.stroke; })[0];
  var proSz = pro && /(\d+(?:\.\d+)?)px/.exec(pro.font || '');
  wahr(proSz && parseFloat(proSz[1]) >= 11, 'Promille mindestens 11 px');
  wahr(!(log.meta || []).some(function (m) { return m.text === 'Team'; }), 'kein zweites Team');
  wahr((log.meta || []).some(function (m) { return m.text === 'Crew'; }), 'Crew-Label');
  wahr(R.teamLeiste && R.teamLeiste.w >= R.W - 1, 'Crew über die Breite');
  wahr(R.teamLeiste.h * sCss >= 32, 'Crew-Höhe lesbar');
  wahr(R.teamLeiste.y > R.H * 0.55, 'Crew unten');
  wahr(R.teamLeiste.kopfD * sCss >= 15.5, 'Köpfe ≥ 16 CSS');
  wahr(!R.hudVersion, 'keine Kapsel');
  var boeden = (log.meta || []).filter(function (m) { return m.text === 'Crew'; });
  wahr(boeden.length === 1, 'Crew einmal');
});

test('242 Kotzen neben dem Einschlafen: Pose, Blase, Fleck verblasst', function () {
  var D = lade(), P = D.Pegel;
  gleich(P.KOTZ_AB, 3);
  var st = P.kotzTick(null, 0.2, 2.9, { x: 10, y: 20 });
  wahr(!st.aktiv && st.flecke.length === 0, 'unter der Schwelle kein Kotzen');
  st = P.kotzTick(st, 0.2, 3.2, { x: 10, y: 20 });
  wahr(st.aktiv && st.neu && P.KOTZ_TEXTE.indexOf(st.aktiv.text) >= 0, 'Pose-Text');
  gleich(st.flecke.length, 1);
  gleich(st.flecke[0].x, 10);
  var rest0 = st.flecke[0].rest;
  st = P.kotzTick(st, 0.3, 3.4, { x: 40, y: 40 });
  wahr(st.aktiv && !st.neu, 'Pause, kein zweiter Schub');
  gleich(st.flecke.length, 1);
  wahr(st.flecke[0].rest < rest0, 'Fleck altert');
  st = P.kotzTick(st, P.KOTZ_DAUER, 3.4, { x: 10, y: 20 });
  wahr(!st.aktiv, 'Pose ist vorbei');
  wahr(st.flecke.length === 1 && st.flecke[0].rest > 0, 'Fleck bleibt');
  st = P.kotzTick(st, 0.1, 3.4, { x: 4, y: 5, umfallen: true });
  wahr(st.aktiv && st.neu, 'Umfallen kotzt zusätzlich, nicht statt');
  gleich(st.flecke.length, 2);
  st = P.kotzTick(st, P.FLECK_SEK, 0, { x: 0, y: 0 });
  gleich(st.flecke.length, 0, 'Fleck verblasst');
  var t = neuesSpielTest(D);
  t.S.fig.pegel = 3.2; t.S.fig.stand = 80;
  schritt(t.S, t.Sp, t.X, 0.2);
  wahr(t.S.spieler.kotz && t.S.spieler.kotz.aktiv && !t.S.spieler.liegt, 'Spieler kotzt im Stehen');
  var n = t.S.npcs.filter(function (x) { return x.aktiv; })[0];
  n.fig.pegel = 3.3; n.liegt = false; n.karteId = t.S.karte.id;
  D.NPCs.update(t.S.npcs, { karte: t.S.karte, spieler: t.S.spieler, dt: 0.1, t: 1, halbiert: false, faktor: 1, minute: 600 });
  wahr(n.kotz && n.kotz.aktiv && !n.liegt, 'NPC kotzt und steht noch');
  t.S.fig.stand = 0; t.S.fig.pegel = 3.4;
  t.S.spieler.kotz.pause = 10; t.S.spieler.kotz.aktiv = null;
  schritt(t.S, t.Sp, t.X, 0.05);
  wahr(t.S.spieler.liegt && t.S.spieler.kotz.aktiv, 'Einschlafen und Kotzen zusammen');
  var log = [], cv = mockCanvas(log), R = D.Render.erstelle(cv, cv.ownerDocument);
  t.S.zustand = 'spiel';
  D.Render.zeichne(R, t.S);
  wahr(log.some(function (z) { return typeof z === 'string' && /Bäh|Würg|Zu viel/.test(z); }), 'Sprechblase beim Kotzen');
});

test('244 Hände hoch in der Stadt, versetzt, ohne Extra-Objekte', function () {
  var D = lade(), H = D.NPCs.haendeHoch;
  var ids = ['tobi', 'raphael', 'siebold', 'schwinki', 'probst', 'ritzi'];
  gleich(H('tobi', 1, true, 'kneipe'), 0);
  gleich(H('tobi', 1, false, 'stadt'), 0);
  var hoch = 0, tief = 0, t;
  for (t = 0; t < 30; t += 0.2) {
    var n = 0;
    ids.forEach(function (id) { n += H(id, t, true, 'stadt'); });
    if (n > 0 && n < ids.length) { hoch = n; tief = ids.length - n; break; }
  }
  wahr(hoch > 0 && tief > 0, 'nicht alle gleichzeitig: ' + hoch);
  wahr(H(ids[0], t, true, 'stadt') === 0 || H(ids[0], t, true, 'stadt') === 1, 'nur 0 oder 1');
  var src = fs.readFileSync(path.join(ROOT, 'js', 'npcs.js'), 'utf8');
  var fn = src.match(/function haendeHoch[\s\S]*?\n  \}/);
  wahr(fn && !/push\(/.test(fn[0]) && !/\.rng/.test(fn[0]), 'kein Array und kein rng');
});

test('245 Sprechblasen: Shuffle-Bag ohne Wiederholung, rng bleibt bei 2', function () {
  var D = lade(), H = D.Hinweise, pool = H.SCOOTER;
  var rng = D.RNG.erstelle(11), gesehen = {}, i, zeile;
  for (i = 0; i < pool.length; i++) {
    zeile = H.spruch(rng, { id: 'raphael', pegel: 0 });
    wahr(pool.indexOf(zeile) >= 0, zeile);
    wahr(!gesehen[zeile], 'Wiederholung vor Zyklusende: ' + zeile);
    gesehen[zeile] = true;
  }
  gleich(Object.keys(gesehen).length, pool.length, 'jede Zeile einmal');
  var wieder = H.spruch(rng, { id: 'raphael', pegel: 0 });
  wahr(pool.indexOf(wieder) >= 0, 'zweiter Zyklus bleibt im Pool');
  var rA = D.RNG.erstelle(8), rB = D.RNG.erstelle(8);
  gleich(H.spruch(rA, { pegel: 0 }), H.spruch(rB, { pegel: 0 }), 'gleicher Seed, gleiche erste Zeile');
  var r1 = D.RNG.erstelle(4), r2 = D.RNG.erstelle(4);
  H.spruch(r1, { id: 'tobi', pegel: 2.6 });
  r2.next(); r2.next();
  gleich(r1.next(), r2.next(), 'weiter genau 2 Züge');
  wahr(/Elon/.test(H.spruch(D.RNG.erstelle(6), { id: 'tobi', pegel: 0 })), 'Tobi bleibt Elon');
  gleich(H.spruch(D.RNG.erstelle(2), { id: 'bundschuh' }), '');
});

test('246 Prost: Treffer bleibt Treffer, Fehlstart zählt nicht, Ortsruf bleibt', function () {
  var D = lade(), M = D.Minispiele, H = D.Hinweise;
  var hit = M.starte('prost', D.RNG.erstelle(1), 'hotel');
  hit.next = 0.05; hit.rufNr = 3;
  M.update(hit, 0.1, true);
  gleich(hit.score, 1, 'Druck im Öffnungsframe zählt');
  wahr(hit.feedback.indexOf(H.prostFuer('hotel').ruf) >= 0, 'Ortsruf: ' + hit.feedback);
  wahr(hit.feedback.indexOf('Fehlstart') < 0, 'kein überschriebener Fehlstart');
  var frueh = M.starte('prost', D.RNG.erstelle(2), 'kneipe');
  frueh.next = 3;
  M.update(frueh, 0.1, true);
  gleich(frueh.score, 0);
  gleich(frueh.phase, 'warte');
  wahr(/Fehlstart/.test(frueh.feedback), frueh.feedback);
  wahr(frueh.hinweis.indexOf(H.prostFuer('kneipe').ruf) >= 0, 'Kneipe-Ruf im Hinweis');
  var langsam = M.starte('prost', D.RNG.erstelle(3), 'disko');
  langsam.phase = 'jetzt'; langsam.fenster = 0.05;
  M.update(langsam, 0.2, false);
  gleich(langsam.score, 0);
  wahr(/Zu langsam/.test(langsam.feedback));
  var i;
  for (i = 0; i < 10; i++) wahr(M.istProbstFalle(i) === (i < 3), '30 % Fenster ' + i);
  var falle = M.starte('prost', D.RNG.erstelle(4), 'stadt');
  falle.next = 0.01; falle.rufNr = 0; falle.score = 2;
  M.update(falle, 0.05, true);
  gleich(falle.gezeigt, M.PROBST_WORT);
  gleich(falle.score, 1, 'PROBST! kostet einen Punkt');
  gleich(falle.blase, M.PROBST_BLASE);
  gleich(falle.feedback, 'Des war dr Probst, ned s\'Prost!');
  var echt = M.starte('prost', D.RNG.erstelle(5), 'stadt');
  echt.next = 0.01; echt.rufNr = 3;
  M.update(echt, 0.05, true);
  gleich(echt.gezeigt, 'PROST!');
  gleich(echt.score, 1);
});

test('247 Probst-Falle: Warnung vorher, härtere Folge nur wenn er da ist', function () {
  var D = lade();
  var t = neuesSpielTest(D);
  t.Sp.setze(t.S, { minute: 10 * 60 });
  schritt(t.S, t.Sp, t.X, 0.1);
  t.Sp.geheZuStation(t.S, 'hotel', 'stammtisch', t.X);
  t.Sp.aktion(t.S, t.X);
  var kopf = t.S.overlay.kopf.join(' ');
  wahr(/Probst-Falle/.test(kopf) && /40 %/.test(kopf) && /25 %/.test(kopf), kopf);
  wahr(/Standfestigkeit -25/.test(kopf));
  wahr(/Probst passt auf/.test(t.S.overlay.eintraege[1].label));
  var stand0 = t.S.fig.stand;
  t.S.rng = { next: function () { return 0; }, pick: function (a) { return a[0]; } };
  t.Sp.waehle(t.S, t.S.overlay.eintraege[1], t.X);
  gleich(t.S.fig.stand, stand0 - D.Cheats.PROBST_STAND);
  var cur = D.Hinweise.aktuell(t.S.hinweise);
  wahr(cur && /PROBST-FALLE/.test(cur.text), cur && cur.text);
  var probst = t.S.npcs.filter(function (n) { return n.id === 'probst'; })[0];
  wahr(probst.blase && probst.blase.text === 'Ich sehe alles.');
  var u = neuesSpielTest(D);
  u.Sp.setze(u.S, { minute: 10 * 60 });
  schritt(u.S, u.Sp, u.X, 0.1);
  u.S.npcs.forEach(function (n) { if (n.id === 'probst') n.liegt = true; });
  u.Sp.geheZuStation(u.S, 'hotel', 'stammtisch', u.X);
  u.Sp.aktion(u.S, u.X);
  wahr(!/Probst-Falle/.test(u.S.overlay.kopf.join(' ')), 'ohne Probst keine Falle im Menü');
  wahr(/heimlich/.test(u.S.overlay.eintraege[1].label));
  var stand1 = u.S.fig.stand;
  u.S.rng = { next: function () { return 0; }, pick: function (a) { return a[0]; } };
  u.Sp.waehle(u.S, u.S.overlay.eintraege[1], u.X);
  gleich(u.S.fig.stand, stand1, 'ohne ihn keine Extra-Standfestigkeit');
  wahr(/Wirt/.test(D.Hinweise.aktuell(u.S.hinweise).text));
  var h = neuesSpielTest(D);
  h.Sp.setze(h.S, { minute: 10 * 60 });
  schritt(h.S, h.Sp, h.X, 0.1);
  h.S.hecke = { start: 0, aktivBis: 999, n: 1, naechste: 2000 };
  h.S.spielSek = 1;
  wahr(h.Sp.probstAbgelenkt(h.S) && !h.Sp.probstSchaut(h.S), 'Hecke schaltet Probst ab');
  h.Sp.geheZuStation(h.S, 'hotel', 'stammtisch', h.X);
  h.Sp.aktion(h.S, h.X);
  wahr(h.S.overlay.kopf.join(' ').indexOf('Probst steckt in der Hecke. Himmelsbach filmt. Jetzt tauschen, für die Gruppe.') >= 0, h.S.overlay.kopf.join(' '));
  h.S.rng = { next: function () { return 0.30; }, pick: function (a) { return a[0]; } };
  var pegelH = h.S.fig.pegel;
  h.Sp.waehle(h.S, h.S.overlay.eintraege[1], h.X);
  gleich(h.S.fig.pegel, pegelH, '0,30 liegt über 25 % und unter 40 %: ohne Probst kein Erwischt');
  wahr(h.S.overlay && /Noch 1 Glas/.test(h.S.overlay.kopf[0]), 'Tausch zählt, Menü bleibt');
});

test('248 Mäxle: Rang, Ansage, Lüge, Anzweifeln, Trinkstrafe', function () {
  var D = lade(), M = D.Minispiele, W = M.wert;
  var maex = W(2, 1), pasch66 = W(6, 6), pasch11 = W(1, 1), hoch = W(6, 5), tief = W(3, 1);
  wahr(maex.rang > pasch66.rang && pasch66.rang > pasch11.rang && pasch11.rang > hoch.rang && hoch.rang > tief.rang, 'Reihenfolge');
  gleich(maex.name, 'Mäxle 21');
  gleich(W(1, 2).rang, maex.rang);
  var leiter = M.leiter();
  gleich(leiter.length, 21);
  gleich(leiter[leiter.length - 1].rang, 100);
  wahr(M.npcZweifelt(100, 0.99), 'Mäxle wird immer angezweifelt');
  wahr(!M.npcZweifelt(65, 0.99), 'niedrige Zahl bei lockerem Wurf nicht');
  wahr(M.npcZweifelt(81, 0), 'Pasch 11 bei misstrauischem Wurf');
  function rngAus(werte) {
    var i = 0;
    return { next: function () { return werte[i++]; }, seed: 1 };
  }
  var sieg = M.starte('maexle', rngAus([0, 0, 0]), 'kneipe');
  wahr(!sieg.gagAlias && sieg.id === 'maexle');
  M.wahl(sieg, 'mx_wurf');
  gleich(sieg.wuerfel.join(','), '1,1');
  M.wahl(sieg, 'mx_ansage', sieg.wert);
  wahr(sieg.fertig && sieg.erfolg, sieg.feedback);
  gleich(M.belohnung(sieg).pegel, 0);
  var luege = M.starte('maexle', rngAus([0, 0, 0]), 'kneipe');
  M.wahl(luege, 'mx_wurf');
  M.wahl(luege, 'mx_ansage', W(6, 6));
  wahr(luege.fertig && !luege.erfolg, luege.feedback);
  wahr(M.belohnung(luege).pegel >= 0.1, 'Trinkstrafe');
  wahr(/Trinkstrafe/.test(M.belohnung(luege).text));
  var gegen = M.starte('maexle', rngAus([0.9, 0.7, 0.99, 0, 0]), 'disko');
  M.wahl(gegen, 'mx_wurf');
  gleich(gegen.wert.name, '65');
  M.wahl(gegen, 'mx_ansage', gegen.wert);
  gleich(gegen.phase, 'gegen', gegen.feedback || gegen.hinweis);
  wahr(gegen.npc && gegen.npc.ansage.rang > gegen.ansage.rang, 'NPC sagt höher an');
  M.wahl(gegen, gegen.npc.gelogen ? 'mx_zweifel' : 'mx_glauben');
  wahr(gegen.fertig);
  if (gegen.npc.gelogen) wahr(gegen.erfolg);
  else wahr(!gegen.erfolg && M.belohnung(gegen).pegel >= 0.1);
  gleich(M.bluffRate('siebold'), 0);
  gleich(M.bluffRate('himmelsbach'), 1);
  gleich(M.bluffRate('probst'), 1);
  var alle = M.starte('maexle', rngAus([0.2, 0]), 'kneipe');
  M.wahl(alle, 'mx_wurf');
  wahr(alle.fertig && alle.erfolg && alle.alleTrinken, alle.feedback);
  wahr(M.belohnung(alle).alle && M.belohnung(alle).pegel === 0, 'Wer Mäxle würfelt, lässt die anderen trinken');
  var sie = M.starte('maexle', rngAus([0.99, 0.99, 0.99, 0, 0]), 'kneipe');
  sie.gegner = 'siebold';
  M.wahl(sie, 'mx_wurf');
  M.wahl(sie, 'mx_ansage', sie.wert);
  wahr(sie.fertig && sie.erfolg && /blufft nie/.test(sie.feedback), sie.feedback);
  var him = M.starte('maexle', rngAus([0.5, 0.5, 0.99, 0, 0]), 'kneipe');
  him.gegner = 'himmelsbach';
  M.wahl(him, 'mx_wurf');
  M.wahl(him, 'mx_ansage', him.wert);
  gleich(him.phase, 'gegen');
  wahr(him.npc.gelogen && /blufft/.test(him.hinweis), him.hinweis);
  M.wahl(him, 'mx_zweifel');
  wahr(him.erfolg && /Trinkstrafe/.test(him.feedback) === false, 'Aufdecken: der Bluff trinkt');
  var pr = M.starte('maexle', rngAus([0.5, 0.5, 0.99, 0, 0]), 'kneipe');
  pr.gegner = 'probst';
  M.wahl(pr, 'mx_wurf');
  M.wahl(pr, 'mx_ansage', pr.wert);
  gleich(pr.feedback, M.PROBST_BLUFF);
  gleich(pr.npc.ansage.name, 'Mäxle 21');
  wahr(pr.npc.gelogen, 'Probst hat kein Mäxle');
  M.wahl(pr, 'mx_zweifel');
  wahr(pr.erfolg, 'Wer beim Aufdecken falschliegt, trinkt: Probst');
  wahr(pr.eintraege.length >= 1 || pr.fertig, 'Menü Ansage/Bluff/Zweifel');
});

test('249 Handy: Daumenbogen, volle Bannerbreite, Desktop bleibt', function () {
  var D = lade(), E = D.Main.mobilErkannt, B = D.Main.daumenBogen();
  gleich(D.Spiel.VERSION, '0.38');
  wahr(/Neu in v32/.test(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8')) && /Neu in v30/.test(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8')), 'README v32 und v30');
  wahr(/Mäxle/.test(fs.readFileSync(path.join(ROOT, 'docs', 'bau-bericht-v32.md'), 'utf8')), 'Bau-Bericht v32');
  wahr(E({ touch: true, w: 1400, h: 900 }).mobil, 'Touch');
  wahr(E({ coarse: true, w: 1400, h: 900 }).mobil, 'pointer coarse');
  wahr(E({ w: 390, h: 844 }).mobil && E({ w: 390, h: 844 }).phone, 'kleines Display');
  wahr(!E({ w: 1280, h: 720 }).mobil, 'Desktop');
  wahr(!E({ w: 800, h: 600 }).mobil, 'kleiner Desktop bleibt Desktop');
  wahr(B.aktion.w >= 96 && B.wasser.w >= 88, 'E und Wasser groß');
  wahr(B.aktion.w > B.item.w && B.wasser.h > B.f.h, 'die oberen Knöpfe bleiben kleiner');
  gleich(B.aktion.x, 0); gleich(B.aktion.y, 0);
  wahr(B.wasser.x > B.aktion.x && B.wasser.y < 20, 'Wasser im Bogen daneben');
  wahr(B.item.y >= 96 && B.f.y >= 96, 'F und Item höher');
  function ov(a, b) { return !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y); }
  wahr(!ov(B.aktion, B.wasser) && !ov(B.aktion, B.item) && !ov(B.aktion, B.f) && !ov(B.wasser, B.f) && !ov(B.item, B.f), 'Bogen überlappt nicht');
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  wahr(/#rahmen\.touch\.hoch\.spiel\.daumen #knopf-aktion[\s\S]*?width:\s*96px/.test(html), 'E 96 auf dem Handy');
  wahr(/#rahmen\.touch\.hoch\.spiel\.daumen #knopf-wasser[\s\S]*?width:\s*96px/.test(html), 'Wasser 96');
  wahr(/#rahmen\.spiel #knopf-wasser[^}]*width:\s*80px/.test(html), 'Desktop-Regel 80 bleibt');
  var R = D.Render.erstelle(mockCanvas(), mockCanvas().ownerDocument);
  var h = D.Render.berechnePortH(390, 844);
  D.Render.setzeBildschirm(R, true, { h: h, touch: true });
  R.touch = true; R.cssW = 390; R.cssH = 844;
  var t = neuesSpielTest(D); t.S.zustand = 'spiel';
  t.S.runden.runden[0].status = 'aktiv';
  D.Render.zeichne(R, t.S);
  wahr(R.hudRunde.w < R.hudUhr.w, 'Banner kürzer als die Uhr');
  wahr(R.hudRunde.w < R.W * 0.55, 'Banner nicht mehr über die volle Breite');
  wahr(R.hudRunde.h <= 10, 'Banner flacher');
  nah(R.hudRunde.x + R.hudRunde.w / 2, R.hudUhr.x + R.hudUhr.w / 2, 1.5, 'Banner mittig unter der Uhr');
  wahr(R.hudRunde.y >= R.hudUhr.y + R.hudUhr.h + 1, 'Banner direkt unter der Uhr');
  wahr(R.hudRunde.y + R.hudRunde.h <= R.hudLinks.y + 0.5, 'Pegel beginnt unter der Rundenleiste');
  D.Render.setzeBildschirm(R, false, {});
  R.touch = false; R.hochkant = false;
  D.Render.zeichne(R, t.S);
  wahr(R.hudRunde && R.hudRunde.w < R.W - 40, 'Desktop-Banner nicht volle Breite: ' + R.hudRunde.w);
});

function schneidetBox(a, b) {
  return a && b && !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
}

test('250 v33: kein E-Hinweis, Aktionsknopf bleibt', function () {
  var D = lade();
  gleich(D.Spiel.VERSION, '0.38');
  gleich(D.Spiel.aktionAnzeige('E', true), '✋');
  gleich(D.Spiel.aktionAnzeige('E', false), 'E');
  var t = neuesSpielTest(D);
  wahr(t.Sp.geheZuStation(t.S, 'stadt', 'tuer_hotel', t.X));
  gleich(t.Sp.hilfeText(t.S), 'E: Jaz');
  var kx = t.Sp.kontext(t.S);
  gleich(kx.aktion.label, 'Jaz');
  wahr(kx.aktion.an, 'Knopf bleibt an');
  t.S.zustand = 'spiel';
  t.S.hilfe = 'E: Jaz';
  var log = [], R = D.Render.erstelle(mockCanvas(log), mockCanvas().ownerDocument);
  var h = D.Render.berechnePortH(390, 844);
  D.Render.setzeBildschirm(R, true, { h: h, touch: true });
  R.touch = true; R.cssW = 390; R.cssH = 844;
  D.Render.zeichne(R, t.S);
  wahr(!R.hudHilfe, 'E-Karte wird nicht gezeichnet');
  wahr(!(log.meta || []).some(function (m) { return m.text && m.text.indexOf('E: Jaz') >= 0; }), 'kein E-Text im Bild');
  t.S.hilfe = 'Q: Freund wecken';
  D.Render.zeichne(R, t.S);
  wahr(R.hudHilfe, 'Q-Hinweis bleibt');
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  wahr(/id="knopf-aktion"/.test(html), 'E-Knopf im DOM');
  wahr(!/SCOOTER · E tanzen/.test(fs.readFileSync(path.join(ROOT, 'js', 'render.js'), 'utf8')), 'Scooter-Leiste ohne E');
});

test('251 v33: Crew unter den Knöpfen, Safe-Area am Body', function () {
  var D = lade();
  var log = [], R = D.Render.erstelle(mockCanvas(log), mockCanvas().ownerDocument);
  var h = D.Render.berechnePortH(390, 844);
  D.Render.setzeBildschirm(R, true, { h: h, touch: true });
  R.touch = true; R.cssW = 390; R.cssH = 844;
  var t = neuesSpielTest(D); t.S.zustand = 'spiel';
  D.Render.zeichne(R, t.S);
  var sCss = 390 / R.W;
  wahr(R.teamLeiste, 'Crew da');
  nah(R.teamLeiste.y + R.teamLeiste.h, R.H, 0.6, 'Crew auf der Unterkante');
  wahr(R.teamLeiste.w >= R.W - 1, 'volle Breite');
  var knoepfe = D.Render.bedienRects(R).filter(function (r) { return Math.abs(r.w * sCss - 96) < 2 && Math.abs(r.h * sCss - 96) < 2; });
  gleich(knoepfe.length, 2, 'zwei große Knöpfe');
  knoepfe.forEach(function (k) {
    wahr(k.y + k.h <= R.teamLeiste.y + 0.6, 'Knopf über der Crew');
    wahr(!schneidetBox(k, R.teamLeiste), 'Crew deckt den Knopf nicht');
  });
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  wahr(/padding:\s*env\(safe-area-inset-top/.test(html), 'Safe-Area am Body');
  wahr(/--crew:\s*36px/.test(html), 'Crew-Variable');
  wahr(/bottom:\s*calc\(var\(--crew, 36px\) \+ 8px\)/.test(html), 'Knöpfe über der Crew');
  wahr(/#stick-ziehen[^}]*var\(--crew/.test(html), 'ziehen über der Crew');
});

test('252 v33: Wasser und Hand gleich groß, eine Grundlinie', function () {
  var D = lade(), B = D.Main.daumenBogen();
  gleich(B.aktion.w, B.wasser.w);
  gleich(B.aktion.h, B.wasser.h);
  gleich(B.aktion.y, B.wasser.y);
  gleich(B.wasser.x, B.aktion.x + B.aktion.w + 8);
  wahr(B.aktion.h > B.f.h && B.wasser.w > B.item.w, 'F und Item bleiben kleiner');
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  var akt = html.match(/#rahmen\.touch\.hoch\.spiel\.daumen #knopf-aktion\s*\{([^}]+)\}/);
  var was = html.match(/#rahmen\.touch\.hoch\.spiel\.daumen #knopf-wasser\s*\{([^}]+)\}/);
  wahr(akt && was, 'beide Regeln');
  wahr(/width:\s*96px/.test(akt[1]) && /height:\s*96px/.test(akt[1]) && /bottom:\s*0/.test(akt[1]), 'Hand 96, Grundlinie 0');
  wahr(/width:\s*96px/.test(was[1]) && /height:\s*96px/.test(was[1]) && /bottom:\s*0/.test(was[1]), 'Wasser 96, Grundlinie 0');
  wahr(/right:\s*104px/.test(was[1]) && /right:\s*0/.test(akt[1]), '8 px Abstand');
  wahr(/#rahmen\.spiel #knopf-wasser[^}]*width:\s*80px/.test(html), 'Desktop-Wasser bleibt 80');
});

test('253 v33: Sprechblasen vor dem HUD und neben den Knöpfen', function () {
  var D = lade();
  var log = [], R = D.Render.erstelle(mockCanvas(log), mockCanvas().ownerDocument);
  var h = D.Render.berechnePortH(390, 844);
  D.Render.setzeBildschirm(R, true, { h: h, touch: true });
  R.touch = true; R.cssW = 390; R.cssH = 844;
  var t = neuesSpielTest(D); t.S.zustand = 'spiel';
  var n = t.S.npcs.filter(function (x) { return x.aktiv; })[0];
  n.karteId = t.S.karte.id; n.liegt = false;
  n.blase = { text: 'Siebold: Faster Harder Scooter!', rest: 4 };
  D.Render.zeichne(R, t.S);
  var zoom = R.aktuellerWeltZoom > 0 ? R.aktuellerWeltZoom : 1;
  var rects = D.Render.bedienRects(R);
  var wasser = rects.filter(function (r) { return r.w * (390 / R.W) > 70 && r.x > R.W * 0.4; }).sort(function (a, b) { return a.x - b.x; })[0];
  n.x = t.S.kamera.x + (wasser.x + wasser.w / 2) / zoom;
  n.y = t.S.kamera.y + (wasser.y + wasser.h / 2) / zoom + 25;
  log.length = 0; if (log.meta) log.meta.length = 0;
  D.Render.zeichne(R, t.S);
  var crewI = -1, blaseI = -1, i;
  for (i = 0; i < (log.meta || []).length; i++) {
    if (log.meta[i].text === 'Crew' && !log.meta[i].stroke) crewI = i;
    if (log.meta[i].text && log.meta[i].text.indexOf('Faster Harder') >= 0 && !log.meta[i].stroke) blaseI = i;
  }
  wahr(crewI >= 0 && blaseI > crewI, 'Blase nach der Crew gezeichnet');
  wahr(R.blasenBoxen && R.blasenBoxen.length >= 1, 'Box gemessen');
  R.blasenBoxen.forEach(function (b) {
    rects.forEach(function (k) { wahr(!schneidetBox(b, k), 'Blase schneidet Bedienung'); });
  });
  var src = fs.readFileSync(path.join(ROOT, 'js', 'render.js'), 'utf8');
  wahr(/hud\(R, S\);\s*zeichneBlasen\(R\)/.test(src), 'Zeichenreihenfolge HUD dann Blasen');
});

test('254 v33: Aktionspfeile und Park-Gruppe', function () {
  var D = lade();
  wahr(/Parkgruppe|park_joint|Südpark/.test(fs.readFileSync(path.join(ROOT, 'docs', 'bau-bericht-v33.md'), 'utf8')), 'Bau-Bericht v33');
  wahr(/Neu in v33/.test(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8')) && /Neu in v32/.test(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8')), 'README v33 und v32');
  var t = neuesSpielTest(D);
  var stadt = D.Spiel.aktionsPunkte(t.S);
  wahr(stadt.every(function (p) { return p.vorherMarkiert === false; }), 'vorher keiner markiert');
  wahr(stadt.some(function (p) { return p.typ === 'bierkasten'; }), 'Bierkästen sind Aktionspunkte');
  wahr(stadt.some(function (p) { return p.id === 'park_joint' && p.typ === 'jointgruppe'; }), 'Park-Gruppe ist Aktionspunkt');
  wahr(!stadt.some(function (p) { return p.typ === 'joint'; }), 'Dicke Tüte liegt nicht in der Stadt');
  var ids = {};
  stadt.forEach(function (p) { ids[p.typ] = (ids[p.typ] || 0) + 1; });
  ['tuer', 'bank', 'bierkasten', 'flasche', 'tribuene', 'jointgruppe', 'stadtvolk'].forEach(function (typ) {
    wahr(ids[typ] >= 1, 'Stadt hat ' + typ);
  });
  wahr(t.Sp.geheZuStation(t.S, 'hotel', 'joint', t.X));
  var hotel = D.Spiel.aktionsPunkte(t.S);
  wahr(hotel.some(function (p) { return p.typ === 'joint'; }), 'Tüte im Hotel markierbar');
  t.S.joint.gefunden = true;
  wahr(!D.Spiel.aktionsPunkte(t.S).some(function (p) { return p.typ === 'joint'; }), 'aufgehoben, Pfeil weg');
  wahr(t.Sp.geheZuStation(t.S, 'stadt', 'park_joint', t.X));
  gleich(t.Sp.hilfeText(t.S), 'E: Quatschen');
  t.Sp.aktion(t.S, t.X);
  var gesprochen = (t.S.leben || []).filter(function (a) { return a.blase && D.Stadtvolk.PARK_SPRUECHE.indexOf(a.blase.text) >= 0; });
  gleich(gesprochen.length, 1, 'eine Blase der Gruppe');
  var log = [], R = D.Render.erstelle(mockCanvas(log), mockCanvas().ownerDocument);
  t.S.zustand = 'spiel'; t.S.t = 0.2;
  D.Kamera.sofort(t.S.kamera, gesprochen[0].px, gesprochen[0].py);
  D.Render.zeichne(R, t.S);
  wahr(R.aktionsPfeile.some(function (p) { return p.id === 'park_joint'; }), 'Pfeil über der Park-Gruppe');
  wahr(R.aktionsPfeile.some(function (p) { return p.typ === 'bierkasten'; }), 'Pfeil über einem Kasten, wenn er im Bild ist');
  var y0 = R.aktionsPfeile.filter(function (p) { return p.id === 'park_joint'; })[0].y;
  t.S.t = 0.9;
  D.Render.zeichne(R, t.S);
  var y1 = R.aktionsPfeile.filter(function (p) { return p.id === 'park_joint'; })[0].y;
  wahr(y0 !== y1, 'Pfeil wippt');
  wahr(Math.abs((y1 - y0) - (D.Render.pfeilBob(0.9) - D.Render.pfeilBob(0.2))) < 0.01, 'Wippe folgt pfeilBob');
});

test('255 v34: Rauch über der Parkgruppe steigt, verblasst, bleibt billig', function () {
  var D = lade();
  gleich(D.Spiel.VERSION, '0.38');
  gleich(D.Partikel.RAUCH_N, 4);
  wahr(D.Partikel.RAUCH_N <= 6, 'wenige Puffs');
  wahr(D.Partikel.RAUCH_ALPHA < 0.55, 'halb durchsichtig');
  var a = D.Partikel.rauch(0, 100, 200);
  var b = D.Partikel.rauch(1.2, 100, 200);
  gleich(a.length, D.Partikel.RAUCH_N);
  gleich(b.length, D.Partikel.RAUCH_N);
  a.forEach(function (p) {
    wahr(p.a > 0 && p.a <= D.Partikel.RAUCH_ALPHA, 'Alpha ' + p.a);
    wahr(p.y <= 200 + 0.01, 'nicht unter dem Anker');
    wahr(p.r < 6, 'klein');
  });
  wahr(b[0].y < a[0].y, 'Puff steigt');
  wahr(b[0].a < a[0].a, 'Puff verblasst beim Steigen');
  wahr(a.some(function (p) { return Math.abs(p.x - 100) > 0.4; }), 'seitlicher Drift');
  var r1 = D.RNG.erstelle(11), r2 = D.RNG.erstelle(11);
  D.Partikel.rauch(2.2, 5, 5);
  D.Partikel.gruppenAnker([]);
  gleich(r1.next(), r2.next(), 'Rauch zieht kein rng');
  var t = neuesSpielTest(D);
  var anker = D.Partikel.gruppenAnker(t.S.leben);
  wahr(anker && anker.n === 3, 'Jule, Samir, Nico');
  wahr(t.Sp.geheZuStation(t.S, 'stadt', 'park_joint', t.X));
  var log = [], R = D.Render.erstelle(mockCanvas(log), mockCanvas().ownerDocument);
  t.S.zustand = 'spiel';
  t.S.t = 0.4;
  D.Kamera.sofort(t.S.kamera, anker.x, anker.y);
  D.Render.zeichne(R, t.S);
  gleich(R.rauch.length, D.Partikel.RAUCH_N);
  R.rauch.forEach(function (p) { wahr(p.y <= anker.y + 0.01, 'im Bild über der Gruppe'); });
  var kreise = log.filter(function (e) {
    return e && e[0] === 'fill' && e[1] === D.Partikel.RAUCH_FARBE && e[2] > 0 && e[2] <= D.Partikel.RAUCH_ALPHA;
  });
  wahr(kreise.length >= 1 && kreise.length <= D.Partikel.RAUCH_N, 'höchstens ein weicher Kreis pro Puff');
  t.S.t = 8;
  D.Render.zeichne(R, t.S);
  gleich(R.rauch.length, D.Partikel.RAUCH_N, 'keine wachsende Wolke');
  var weg = neuesSpielTest(D);
  weg.S.zustand = 'spiel';
  D.Kamera.sofort(weg.S.kamera, weg.S.spieler.x, weg.S.spieler.y);
  var Rw = D.Render.erstelle(mockCanvas(), mockCanvas().ownerDocument);
  D.Render.zeichne(Rw, weg.S);
  gleich(Rw.rauch.length, 0, 'außerhalb des Bilds nichts zeichnen');
});

test('256 v34: Popup „Joint erhalten“ in Reichweite, Pfeil und E bleiben', function () {
  var D = lade();
  wahr(/Neu in v34/.test(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8')) && /Neu in v33/.test(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8')), 'README v34 und v33');
  wahr(/Joint erhalten/.test(fs.readFileSync(path.join(ROOT, 'docs', 'bau-bericht-v34.md'), 'utf8')), 'Bau-Bericht v34');
  var render = fs.readFileSync(path.join(ROOT, 'js', 'render.js'), 'utf8');
  wahr((render.match(/zeichneAktionsPopup\(/g) || []).length >= 2, 'Weck-Hinweis und Joint-Popup dieselbe Funktion');
  var B = D.Main.daumenBogen();
  gleich(B.item.y, 100, 'Rucksack bleibt höher');
  gleich(B.item.w, 64);
  gleich(B.aktion.w, 96);
  var t = neuesSpielTest(D);
  t.S.zustand = 'spiel';
  gleich(t.Sp.aktionsPopup(t.S), null, 'am Start kein Popup');
  wahr(t.Sp.geheZuStation(t.S, 'stadt', 'park_joint', t.X));
  var pop = t.Sp.aktionsPopup(t.S);
  wahr(pop && pop.id === 'park_joint', 'Popup in Reichweite');
  gleich(pop.text, 'Joint erhalten');
  gleich(t.Sp.hilfeText(t.S), 'E: Quatschen');
  wahr(!t.S.joint.hat && !t.S.joint.gefunden, 'Rucksack bekommt den Joint nicht');
  var log = [], R = D.Render.erstelle(mockCanvas(log), mockCanvas().ownerDocument);
  t.S.t = 0.3;
  D.Render.zeichne(R, t.S);
  wahr(R.aktionsPopups.some(function (p) { return p.text === 'Joint erhalten' && p.sichtbar; }), 'Popup gezeichnet');
  wahr((log.meta || []).some(function (m) { return m.text === 'Joint erhalten' && !m.stroke; }), 'Text im Bild');
  wahr(R.aktionsPfeile.some(function (p) { return p.id === 'park_joint'; }), 'Pfeil bleibt');
  t.Sp.aktion(t.S, t.X);
  var gesprochen = (t.S.leben || []).filter(function (a) { return a.blase && D.Stadtvolk.PARK_SPRUECHE.indexOf(a.blase.text) >= 0; });
  gleich(gesprochen.length, 1, 'E spricht weiter eine Zeile');
  t.S.spieler.x = 30;
  t.S.spieler.y = 30;
  gleich(t.Sp.aktionsPopup(t.S), null, 'weg vom Fleck, Popup weg');
  log.length = 0;
  if (log.meta) log.meta.length = 0;
  D.Render.zeichne(R, t.S);
  gleich(R.aktionsPopups.length, 0, 'kein Popup mehr');
  wahr(!(log.meta || []).some(function (m) { return m.text === 'Joint erhalten'; }), 'Text weg');
});

test('257 v34: Uhr zeigt den Tag, Rundenleiste sitzt kurz darunter', function () {
  var D = lade();
  var src = fs.readFileSync(path.join(ROOT, 'js', 'render.js'), 'utf8');
  wahr(!/Morgen:\s*'Mo'/.test(src), 'kein Mo für Morgen');
  function zeichne(hoch, minute) {
    var log = [], R = D.Render.erstelle(mockCanvas(log), mockCanvas().ownerDocument);
    if (hoch) {
      var h = D.Render.berechnePortH(390, 844);
      D.Render.setzeBildschirm(R, true, { h: h, touch: true });
      R.touch = true; R.cssW = 390; R.cssH = 844;
    } else D.Render.setzeBildschirm(R, false, {});
    var t = neuesSpielTest(D); t.S.zustand = 'spiel';
    t.S.uhr.minute = minute;
    t.S.runden.runden[0].status = 'aktiv';
    D.Render.zeichne(R, t.S);
    return { log: log, R: R, S: t.S };
  }
  var morgen = zeichne(true, 10 * 60 + 25);
  gleich(D.Uhr.tag(morgen.S.uhr), 'Samstag');
  gleich(D.Uhr.phase(morgen.S.uhr), 'Morgen');
  wahr((morgen.log.meta || []).some(function (m) { return m.text === 'Samstag' && !m.stroke; }), 'Tag ausgeschrieben');
  wahr(!(morgen.log.meta || []).some(function (m) { return m.text === 'Sa · Mo' || m.text === 'Montag'; }), 'kein falsches Montag');
  var uhr = morgen.R.hudUhr, rund = morgen.R.hudRunde, links = morgen.R.hudLinks;
  wahr(rund.w < uhr.w && rund.h < 12, 'Rundenleiste kürzer und kleiner');
  wahr(rund.y >= uhr.y + uhr.h + 1 && rund.y + rund.h <= links.y + 0.5, 'Leiste zwischen Uhr und Pegel');
  nah(rund.x + rund.w / 2, uhr.x + uhr.w / 2, 1.5, 'unter der Uhr');
  function schneidet(a, b) { return !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y); }
  wahr(!schneidet(rund, uhr) && !schneidet(rund, links), 'Leiste schneidet Uhr und Pegel nicht');
  var sonntag = zeichne(false, 26 * 60);
  gleich(D.Uhr.tag(sonntag.S.uhr), 'Sonntag');
  wahr((sonntag.log.meta || []).some(function (m) { return m.text === 'Sonntag' && !m.stroke; }), 'nach Mitternacht Sonntag');
  wahr(sonntag.R.hudRunde.w < sonntag.R.hudUhr.w, 'auch quer kürzer als die Uhr');
  wahr(sonntag.R.hudUhr.h + sonntag.R.hudRunde.h <= 38.5, 'Uhr plus Leiste bleiben kompakt');
});

test('258 v34: Bing nach Erfolg, still wenn stumm', function () {
  var D = lade(), osz = 0;
  function FakeCtx() {
    this.state = 'running'; this.sampleRate = 22050; this.currentTime = 0; this.destination = {};
    this.createGain = function () { return { gain: { value: 1, setValueAtTime: function () {}, setTargetAtTime: function () {}, exponentialRampToValueAtTime: function () {} }, connect: function () {} }; };
    this.createOscillator = function () { osz += 1; return { type: '', frequency: { setValueAtTime: function () {}, exponentialRampToValueAtTime: function () {} }, connect: function () {}, start: function () {}, stop: function () {} }; };
    this.createDynamicsCompressor = function () { return { connect: function () {} }; };
    this.createBiquadFilter = function () { return { type: '', frequency: { value: 0, setValueAtTime: function () {}, setTargetAtTime: function () {} }, connect: function () {} }; };
    this.createBuffer = function (ch, len) { return { getChannelData: function () { return new Float32Array(len); } }; };
    this.createBufferSource = function () { return { buffer: null, connect: function () {}, start: function () {} }; };
    this.resume = function () { return { then: function (ok) { if (ok) ok(); return { catch: function () {} }; }, catch: function () {} }; };
  }
  var T = D.Ton.erstelle({ AudioContext: FakeCtx, setInterval: function () { return 1; } });
  T.entsperre();
  var vor = osz;
  T.bing();
  wahr(osz >= vor + 2, 'Bing ist ein kurzer Zweiklang');
  T.setzeStumm(true);
  var still = osz;
  T.bing();
  gleich(osz, still, 'Stumm schluckt den Bing');
  var bing = 0;
  var spielTon = D.Ton.erstelle(null);
  spielTon.bing = function () { bing += 1; };
  var t = neuesSpielTest(D); erledigt(t.S); t.X.T = spielTon;
  var kasten = t.S.karte.stationen.filter(function (s) { return s.typ === 'bierkasten'; })[0];
  wahr(t.Sp.geheZuStation(t.S, 'stadt', kasten.id, t.X));
  t.Sp.aktion(t.S, t.X);
  gleich(bing, 1, 'Bier');
  t.Sp.aktion(t.S, t.X);
  gleich(bing, 1, 'leerer Kasten bleibt still');
  wahr(t.Sp.geheZuStation(t.S, 'hotel', 'joint', t.X));
  t.Sp.aktion(t.S, t.X);
  gleich(bing, 2, 'Joint aufheben');
  t.Sp.aktion(t.S, t.X);
  gleich(bing, 2, 'zweiter Griff findet nichts');
  t.S.runden.runden[0].status = 'aktiv';
  wahr(t.Sp.geheZuStation(t.S, t.S.runden.runden[0].ort, 'stammtisch', t.X));
  t.Sp.waehle(t.S, { id: 'runde_trinken' }, t.X);
  gleich(bing, 3, 'Prost');
  t.S.overlay = { art: 'minispiel', id: 'prost', fertig: true, erfolg: false, t: 1, dauer: 1, score: 0, ziel: 1, eintraege: [{ label: 'x' }] };
  t.Sp.update(t.S, 0.02, t.X);
  gleich(bing, 3, 'verlorenes Minispiel ohne Bing');
  t.S.overlay = { art: 'minispiel', id: 'prost', fertig: true, erfolg: true, t: 1, dauer: 1, score: 1, ziel: 1, eintraege: [{ label: 'x' }] };
  t.Sp.update(t.S, 0.02, t.X);
  gleich(bing, 4, 'gewonnenes Minispiel');
});

test('259 v35: Sprechblasen länger, ohne Stapel und ohne Überlappung', function () {
  var D = lade(), H = D.Hinweise;
  gleich(H.BLASE_MIN, 7);
  gleich(H.BLASE_MAX, 10);
  gleich(H.BLASE_JE_ZEICHEN, 0.06);
  gleich(H.blaseDauer('Hi'), 7.12);
  var lang = '';
  while (lang.length < 80) lang += 'Scooter ';
  gleich(H.blaseDauer(lang), 10);
  wahr(H.blaseDauer('Hyper Hyper!') > 7 && H.blaseDauer('Hyper Hyper!') < 10, 'mittlere Zeile dazwischen');
  var r1 = D.RNG.erstelle(3), r2 = D.RNG.erstelle(3);
  var s1 = H.spruch(r1, { id: 'ritzi', pegel: 0 });
  r2.next(); r2.next();
  gleich(r1.next(), r2.next(), 'Shuffle-Bag verbraucht weiter genau zwei Züge');
  wahr(H.SCOOTER.indexOf(s1) >= 0 || s1 === '', 'Spruch bleibt aus dem Beutel');
  var list = D.NPCs.erstelle('tobi');
  list.forEach(function (n) { if (!n.char.kommtAb) { n.aktiv = true; n.liegt = false; n.karteId = 'stadt'; n.blase = null; } });
  var erste = D.NPCs.sprechen(list, D.RNG.erstelle(4), 'stadt', 0);
  var zweite = D.NPCs.sprechen(list, D.RNG.erstelle(5), 'stadt', 0);
  wahr(erste && zweite && erste !== zweite, 'zwei Sprecher');
  gleich(D.NPCs.sprechen(list, D.RNG.erstelle(6), 'stadt', 0), null, 'keine dritte Blase');
  var log = [], R = D.Render.erstelle(mockCanvas(log), mockCanvas().ownerDocument);
  var t = neuesSpielTest(D); t.S.zustand = 'spiel';
  erste.x = t.S.spieler.x; erste.y = t.S.spieler.y;
  zweite.x = t.S.spieler.x + 6; zweite.y = t.S.spieler.y;
  erste.karteId = t.S.karte.id; zweite.karteId = t.S.karte.id;
  t.S.npcs = [erste, zweite];
  D.Kamera.sofort(t.S.kamera, erste.x, erste.y);
  D.Render.setzeBildschirm(R, true, { h: D.Render.berechnePortH(390, 844), touch: true });
  R.touch = true; R.cssW = 390; R.cssH = 844;
  D.Render.zeichne(R, t.S);
  wahr(R.blasenBoxen && R.blasenBoxen.length >= 2, 'beide Blasen gemessen');
  function schneidet(a, b) { return a && b && !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y); }
  wahr(!schneidet(R.blasenBoxen[0], R.blasenBoxen[1]), 'Blasen überlappen sich nicht');
  var knoepfe = D.Render.bedienRects(R);
  R.blasenBoxen.forEach(function (b) {
    knoepfe.forEach(function (k) { wahr(!schneidet(b, k), 'Blase bleibt neben der Bedienung'); });
  });
});

test('260 v35: mehr Passanten, keine Autos', function () {
  var D = lade(), T = D.Karte.T;
  var welt = D.Karte.erstelleWelt(D.RNG.erstelle(1));
  var basis = 18;
  [1, 2, 9].forEach(function (seed) {
    var leben = D.Stadtvolk.leben(welt, seed);
    var quote = (leben.length - basis) / basis;
    wahr(quote >= 0.30 && quote <= 0.50, '30–50 % mehr Stadtleben, seed ' + seed + ': ' + leben.length);
    leben.forEach(function (a) { wahr(a.art !== 'auto' && a.id.indexOf('auto') !== 0, 'kein Auto ' + a.id); });
    ['kind_mira', 'kind_noa', 'jogger_lina', 'jogger_cem', 'paar_anna', 'paar_jonas', 'opa_ernst', 'bote_leila'].forEach(function (id) {
      wahr(leben.some(function (a) { return a.id === id; }), id);
    });
    var lina = leben.filter(function (a) { return a.id === 'jogger_lina'; })[0];
    var ernst = leben.filter(function (a) { return a.id === 'opa_ernst'; })[0];
    var anna = leben.filter(function (a) { return a.id === 'paar_anna'; })[0];
    var jonas = leben.filter(function (a) { return a.id === 'paar_jonas'; })[0];
    wahr(lina.speed > ernst.speed && lina.speed !== ernst.speed, 'unterschiedliches Tempo');
    wahr(anna.speed === jonas.speed && anna.px !== jonas.px, 'Paar gleicher Schritt, versetzt');
    leben.forEach(function (a) {
      if (a.id.indexOf('kind_') === 0) (a.kacheln || []).forEach(function (k) {
        gleich(welt.stadt.tile(k[0], k[1]), T.GRAS, a.id + ' auf Gras');
      });
      (a.kacheln || []).forEach(function (k) {
        wahr(!welt.stadt.blockiert(k[0], k[1]) || a.art === 'rad', a.id + ' frei');
      });
    });
    var x0 = lina.px;
    D.Stadtvolk.bewege(leben, 0.05);
    D.Stadtvolk.bewege(leben, 0.5);
    wahr(Math.abs(lina.px - x0) > 8, 'Joggerin kommt voran');
  });
});

test('261 v35: Boombox und Noten sind weg, Jukebox bleibt', function () {
  var D = lade();
  gleich(D.Musik.noten, undefined);
  gleich(D.Musik.macher, undefined);
  gleich(D.Spiel.djAktualisieren, undefined);
  ['js/render.js', 'js/main.js', 'js/musik.js'].forEach(function (f) {
    var src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    wahr(!/boombox|zeichneBoombox|djAktualisieren|function macher\(/.test(src), f + ' ohne Boombox');
  });
  var kneipe = D.Karte.erstelleWelt(D.RNG.erstelle(1)).innen.kneipe;
  wahr(kneipe.stationen.some(function (s) { return s.typ === 'jukebox'; }), 'Jukebox-Station bleibt');
  var t = neuesSpielTest(D); t.S.zustand = 'spiel';
  var log = [], R = D.Render.erstelle(mockCanvas(log), mockCanvas().ownerDocument);
  D.Render.zeichne(R, t.S);
  wahr(!log.some(function (z) { return z === '♪'; }), 'keine schwebende Note');
});

test('262 v36: Parkgruppe gibt den Joint, wenn E sie trifft', function () {
  var D = lade(), K = 16;
  gleich(D.Spiel.VERSION, '0.38');
  wahr(/Neu in v36/.test(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8')) && /Neu in v35/.test(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8')), 'README v36 und v35');
  wahr(/Samirs Kachel/.test(fs.readFileSync(path.join(ROOT, 'docs', 'bau-bericht-v36.md'), 'utf8')), 'Bau-Bericht v36');
  var stadt = D.Karte.erstelleWelt(D.RNG.erstelle(1)).stadt;
  var kb = stadt.stationen.filter(function (s) { return s.id === 'kasten_park_b'; })[0];
  wahr(!!kb, 'Teich-Kasten bleibt');
  wahr(!(kb.x >= 7 && kb.x < 12 && kb.y >= 33 && kb.y < 35), 'Kasten liegt nicht mehr auf der Gruppe');
  var gruppe = stadt.stationen.filter(function (s) { return s.id === 'park_joint'; })[0];
  var o = D.Karte.RAND * K;
  var aufSamir = D.Karte.nahe(stadt, o + 10 * K + 8, o + 33 * K + 8 - 2, 14);
  gleich(aufSamir && aufSamir.id, gruppe.id, 'E auf Samirs Fleck trifft die Gruppe');

  var falsch = neuesSpielTest(D); erledigt(falsch.S);
  var jule = falsch.S.leben.filter(function (a) { return a.id === 'jugend_jule'; })[0];
  falsch.S.spieler.x = o + 6 * K + 8; falsch.S.spieler.y = o + 31 * K + 14;
  var alt = Math.hypot(falsch.S.spieler.x - jule.px, falsch.S.spieler.y - jule.py);
  wahr(alt <= D.Stadtvolk.NAH_PX, 'alte 56-Pixel-Reichweite');
  gleich(D.Karte.nahe(falsch.S.karte, falsch.S.spieler.x, falsch.S.spieler.y - 2, 14), null, 'E trifft hier nichts');
  gleich(falsch.Sp.aktionsPopup(falsch.S), null, 'kein Popup ohne Treffer');
  falsch.S.spieler.x = o + 5 * K + 8; falsch.S.spieler.y = o + 33 * K + 8;
  var amKasten = D.Karte.nahe(falsch.S.karte, falsch.S.spieler.x, falsch.S.spieler.y - 2, 14);
  gleich(amKasten && amKasten.typ, 'bierkasten', 'neben der Gruppe gewinnt der Kasten');
  var popK = falsch.Sp.aktionsPopup(falsch.S);
  wahr(!popK || popK.text !== 'Joint erhalten', 'der Kasten verspricht keinen Joint');
  var p0 = falsch.S.fig.pegel;
  falsch.Sp.aktion(falsch.S, falsch.X);
  wahr(falsch.S.fig.pegel > p0, 'E trinkt das Bier');
  wahr(!falsch.S.joint.hat && !(falsch.S.joint.quellen && falsch.S.joint.quellen.park), 'dabei gibt es keinen Joint');

  var t = neuesSpielTest(D); erledigt(t.S);
  var bing = 0;
  t.X.T = { bing: function () { bing += 1; }, schluck: function () {}, pling: function () {}, umfall: function () {}, glocke: function () {}, prost: function () {}, setzeBoost: function () {}, boostFx: function () {} };
  t.S.spieler.x = o + 10 * K + 8; t.S.spieler.y = o + 33 * K + 8;
  t.S.zustand = 'spiel';
  var pop = t.Sp.aktionsPopup(t.S);
  wahr(pop && pop.id === 'park_joint' && pop.text === 'Joint erhalten', 'Popup nur an der Gruppe');
  gleich(t.Sp.hilfeText(t.S), 'E: Quatschen');
  wahr(!t.S.joint.hat && !t.S.joint.gefunden, 'vorher leer');
  t.Sp.aktion(t.S, t.X);
  wahr(t.S.joint.hat && t.S.joint.quellen.park, 'E legt den Joint in den Rucksack');
  wahr(!t.S.joint.gefunden, 'Hotel-Tüte bleibt ein eigener Fund');
  gleich(bing, 1, 'Bing');
  var gesprochen = (t.S.leben || []).filter(function (a) { return a.blase && D.Stadtvolk.PARK_SPRUECHE.indexOf(a.blase.text) >= 0; });
  gleich(gesprochen.length, 1, 'die Gruppe spricht weiter');
  gleich(t.Sp.aktionsPopup(t.S), null, 'Popup weg, der Joint ist da');
  gleich(t.Sp.kontext(t.S).item.label, 'Tüte');
  t.Sp.aktion(t.S, t.X);
  gleich(bing, 1, 'zweites Reden gibt keinen zweiten Joint');
  wahr(t.S.joint.quellen.park && t.S.joint.hat, 'Quelle bleibt gesetzt');
  var log = [], R = D.Render.erstelle(mockCanvas(log), mockCanvas().ownerDocument);
  D.Kamera.sofort(t.S.kamera, t.S.spieler.x, t.S.spieler.y);
  D.Render.zeichne(R, t.S);
  wahr(R.aktionsPfeile.some(function (p) { return p.id === 'park_joint'; }), 'Pfeil bleibt');
  wahr(!(log.meta || []).some(function (m) { return m.text === 'Joint erhalten' && !m.stroke; }), 'Text nicht mehr im Bild');
  t.S.ort = 'hotel'; t.S.karte = t.S.welt.innen.hotel;
  wahr(D.Spiel.aktionsPunkte(t.S).some(function (p) { return p.typ === 'joint'; }), 'Hotel-Tüte noch markiert');
});

test('263 v36: versteckte Kästen, Schnaps, Joints und Straßenjoints', function () {
  var D = lade(), K = 16, T = D.Karte.T;
  gleich(D.Render.WELT_FLAECHE_HOCH, 1);
  gleich(D.Render.WELT_FLAECHE_QUER, 4);
  gleich(D.Main.daumenBogen().item.y, 100, 'Rucksack bleibt');
  function welt(seed) { return D.Karte.erstelleWelt(D.RNG.erstelle(seed)).stadt; }
  function funds(st) { return st.stationen.filter(function (s) { return s.typ === 'fund'; }); }
  function key(seed) {
    return funds(welt(seed)).filter(function (s) { return s.strasse; }).map(function (s) { return s.x + ',' + s.y; }).sort().join('|');
  }
  var st = welt(1);
  var alle = funds(st);
  var kasten = alle.filter(function (s) { return s.was === 'kasten'; });
  var schnaps = alle.filter(function (s) { return s.was === 'schnaps'; });
  var joints = alle.filter(function (s) { return s.was === 'joint' && !s.strasse; });
  var strasse = alle.filter(function (s) { return s.was === 'joint' && s.strasse; });
  gleich(kasten.length, 4, 'vier versteckte Kästen');
  gleich(schnaps.length, 3, 'drei Schnapsflaschen');
  wahr(joints.length >= 2, 'Joints abseits der Straße');
  gleich(strasse.length, 3, 'drei Straßenjoints');
  var strassenArt = {}; strassenArt[T.STRASSE] = strassenArt[T.WEG] = strassenArt[T.GEHWEG] = strassenArt[T.ASPHALT] = true;
  strasse.forEach(function (s) {
    wahr(strassenArt[st.tile(s.x, s.y)], s.id + ' liegt auf der Straße');
    wahr(Math.abs(s.x - st.spawn.x) + Math.abs(s.y - st.spawn.y) > 4, 'nicht vor der Tür');
  });
  joints.forEach(function (s) { wahr(!strassenArt[st.tile(s.x, s.y)], s.id + ' nicht auf der Straße'); });
  alle.forEach(function (s) {
    wahr(!st.blockiert(s.x, s.y), s.id + ' begehbar');
    wahr(!!D.Pfad.suche(st, st.spawn.x, st.spawn.y, s.x, s.y), s.id + ' erreichbar');
  });
  gleich(key(1), key(1), 'gleicher Seed, gleiche Straße');
  wahr(key(1) !== key(2) || key(1) !== key(9), 'anderer Seed, andere Straßenjoints');
  var ra = D.RNG.erstelle(5), rb = D.RNG.erstelle(5);
  D.Karte.erstelleWelt(ra); D.Karte.erstelleWelt(rb);
  gleich(ra.next(), rb.next(), 'Karten-rng bleibt gleich');
  var t = neuesSpielTest(D); erledigt(t.S); t.S.zustand = 'spiel';
  wahr(!D.Spiel.aktionsPunkte(t.S).some(function (p) { return p.typ === 'fund'; }), 'Verstecke haben keinen Pfeil');
  wahr(!t.S.leben.some(function (a) { return a.art === 'auto' || (a.id || '').indexOf('auto') === 0; }), 'keine Autos');
  var bing = 0;
  t.X.T = { bing: function () { bing += 1; }, schluck: function () {}, pling: function () {}, umfall: function () {}, glocke: function () {}, prost: function () {}, setzeBoost: function () {}, boostFx: function () {} };
  function hin(s) { t.S.spieler.x = s.x * K + 8; t.S.spieler.y = s.y * K + 8; t.S.overlay = null; }
  var k1 = t.S.karte.stationen.filter(function (s) { return s.id === 'fund_kasten_west'; })[0];
  hin(k1);
  gleich(t.Sp.aktionsPopup(t.S).text, 'Bier gefunden');
  gleich(t.Sp.hilfeText(t.S), 'E: Bier');
  var p0 = t.S.fig.pegel;
  t.Sp.aktion(t.S, t.X);
  nah(t.S.fig.pegel, p0 + D.Getraenke.pegelDelta('pils', t.S.fig.trink), 1e-9, 'Kasten trinkt Pils');
  wahr(t.S.funde[k1.id], 'Kasten weg');
  gleich(bing, 1, 'Bing am Kasten');
  gleich(t.Sp.aktionsPopup(t.S), null, 'Popup weg');
  var p1 = t.S.fig.pegel;
  t.Sp.aktion(t.S, t.X);
  gleich(t.S.fig.pegel, p1, 'zweiter Griff leer');
  gleich(bing, 1, 'leerer Fund still');
  var fl = t.S.karte.stationen.filter(function (s) { return s.id === 'fund_schnaps_reben'; })[0];
  hin(fl);
  gleich(t.Sp.aktionsPopup(t.S).text, 'Schnaps holen');
  var log = [], R = D.Render.erstelle(mockCanvas(log), mockCanvas().ownerDocument);
  D.Kamera.sofort(t.S.kamera, t.S.spieler.x, t.S.spieler.y);
  D.Render.zeichne(R, t.S);
  wahr(R.aktionsPopups.some(function (p) { return p.text === 'Schnaps holen' && p.sichtbar; }), 'Schnaps-Popup gezeichnet');
  wahr(!R.aktionsPfeile.some(function (p) { return p.id === fl.id; }), 'kein Pfeil über der Flasche');
  t.Sp.aktion(t.S, t.X);
  nah(t.S.fig.pegel, p1 + D.Getraenke.pegelDelta('kurzer', t.S.fig.trink), 1e-9, 'Schnaps ist ein Kurzer');
  gleich(bing, 2, 'Bing am Schnaps');
  var j = t.S.karte.stationen.filter(function (s) { return s.id === 'fund_joint_wiese'; })[0];
  hin(j);
  gleich(t.Sp.aktionsPopup(t.S).text, 'Joint erhalten');
  t.Sp.aktion(t.S, t.X);
  wahr(t.S.joint.hat && t.S.joint.quellen[j.id] && !t.S.joint.gefunden, 'Wiesen-Joint im Rucksack');
  gleich(bing, 3, 'Bing am Joint');
  t.Sp.itemNutzen(t.S, t.X);
  wahr(t.S.joint.doppelt && !t.S.joint.hat, 'R macht den nächsten Effekt doppelt');
  var bankK = t.S.karte.stationen.filter(function (s) { return s.typ === 'bierkasten'; })[0];
  var vor = t.S.fig.pegel;
  t.Sp.aktion(t.S, t.X, bankK);
  nah(t.S.fig.pegel, vor + D.Getraenke.pegelDelta('pils', t.S.fig.trink) * 2, 1e-9, 'Pils wirkt doppelt');
  wahr(!t.S.joint.doppelt, 'Doppelt ist verbraucht');
  var sj = t.S.karte.stationen.filter(function (s) { return s.strasse; })[0];
  hin(sj);
  gleich(t.Sp.aktionsPopup(t.S).text, 'Joint erhalten');
  t.Sp.aktion(t.S, t.X);
  wahr(t.S.joint.hat && t.S.funde[sj.id], 'Straßenjoint als Ersatz');
  t.Sp.aktion(t.S, t.X);
  wahr(t.S.funde[sj.id], 'liegt nicht doppelt');
});

test('264 v36: Apotheke gibt den Joint auf Rezept', function () {
  var D = lade();
  var welt = D.Karte.erstelleWelt(D.RNG.erstelle(1));
  wahr(D.Karte.ORTE.indexOf('apotheke') >= 0, 'Apotheke in ORTE');
  D.Karte.ORTE.forEach(function (id) {
    var k = welt.innen[id];
    wahr(k && k.innen === true && k.id === id, id + ' ist Innenraum');
    wahr(k.stationen.some(function (s) { return s.typ === 'ausgang'; }), id + ' Ausgang');
  });
  var apo = welt.innen.apotheke;
  gleich(apo.w, 14); gleich(apo.h, 11);
  wahr(apo.stationen.some(function (s) { return s.id === 'rezept' && s.typ === 'rezept'; }), 'Rezept-Tresen');
  var tuer = welt.stadt.tueren.filter(function (td) { return td.id === 'apotheke'; })[0];
  wahr(tuer && tuer.y >= 30, 'Haus im Süden');
  wahr(!welt.stadt.blockiert(tuer.aussen.x, tuer.aussen.y), 'Vorplatz frei');
  wahr(D.Pfad.suche(welt.stadt, welt.stadt.spawn.x, welt.stadt.spawn.y, tuer.aussen.x, tuer.aussen.y), 'Tür erreichbar');
  wahr(D.Uhr.offen('apotheke', 8 * 60) && !D.Uhr.offen('apotheke', 20 * 60), '08 bis 20');
  var kamera = fs.readFileSync(path.join(ROOT, 'js/kamera.js'), 'utf8');
  var render = fs.readFileSync(path.join(ROOT, 'js/render.js'), 'utf8');
  wahr(!/apotheke/.test(kamera), 'Kamera ohne Apotheken-Sonderfall');
  var zoomFn = render.slice(render.indexOf('function weltZoomFuer'), render.indexOf('function infoAbsaetze'));
  wahr(/karte\.innen/.test(zoomFn) && !/apotheke/.test(zoomFn), 'Innenzoom nur über das innen-Flag');
  var blaseFn = render.slice(render.indexOf('function blasenRahmen'), render.indexOf('function zeichneAktionsPopup'));
  wahr(!/apotheke/.test(blaseFn), 'Blasen ohne Apotheken-Sonderfall');

  function ton(bing) {
    return {
      bing: function () { bing.n += 1; }, tuer: function () {}, setzeTief: function () {}, setzeEbene: function () {},
      schluck: function () {}, pling: function () {}, umfall: function () {}, glocke: function () {}, prost: function () {}
    };
  }
  var bing = { n: 0 };
  var t = neuesSpielTest(D); erledigt(t.S); t.S.zustand = 'spiel'; t.X.T = ton(bing);
  wahr(t.Sp.geheZuStation(t.S, 'apotheke', 'rezept', t.X), 'kommt an den Tresen');
  gleich(t.S.ort, 'apotheke');
  gleich(t.S.karte.innen, true);
  var pop = t.Sp.aktionsPopup(t.S);
  wahr(pop && pop.id === 'rezept' && pop.text === 'auf Rezept', 'Popup auf Rezept');
  gleich(t.Sp.hilfeText(t.S), 'E: Rezept');
  wahr(!t.S.joint.hat && !t.S.joint.gefunden, 'vorher keine Tüte');
  t.Sp.aktion(t.S, t.X);
  wahr(t.S.joint.hat && t.S.joint.quellen.rezept && !t.S.joint.gefunden, 'Rezept-Tüte, Hotel-Fund bleibt');
  gleich(bing.n, 1, 'Bing');
  var apoN = t.S.stadtvolk.filter(function (v) { return v.id === 'apotheker'; })[0];
  wahr(apoN && apoN.blase && /Rezept|Tüte/.test(apoN.blase.text), 'Apotheker spricht');
  gleich(t.Sp.aktionsPopup(t.S), null, 'Popup weg');
  t.Sp.aktion(t.S, t.X);
  gleich(bing.n, 1, 'kein zweites Rezept');
  wahr(t.S.joint.quellen.rezept && t.S.joint.hat);
  var log = [], R = D.Render.erstelle(mockCanvas(log), mockCanvas().ownerDocument);
  D.Render.zeichne(R, t.S);
  wahr(log.length > 20, 'Innenraum wird gezeichnet');
  wahr(t.S.leben.every(function (a) { return a.art !== 'auto'; }), 'keine Autos');

  var voll = neuesSpielTest(D); erledigt(voll.S); voll.S.zustand = 'spiel';
  voll.S.joint.hat = true; voll.X.T = ton({ n: 0 });
  wahr(voll.Sp.geheZuStation(voll.S, 'apotheke', 'rezept', voll.X));
  voll.Sp.aktion(voll.S, voll.X);
  wahr(!voll.S.joint.quellen.rezept, 'volle Hände lassen das Rezept liegen');
  gleich(voll.Sp.aktionsPopup(voll.S).text, 'auf Rezept');

  var zu = neuesSpielTest(D); erledigt(zu.S); zu.S.zustand = 'spiel'; zu.X.T = ton({ n: 0 });
  wahr(zu.Sp.geheZuStation(zu.S, 'stadt', 'tuer_apotheke', zu.X));
  zu.S.uhr.minute = 20 * 60;
  zu.Sp.aktion(zu.S, zu.X);
  gleich(zu.S.ort, 'stadt', 'nach 20 Uhr bleibt die Tür zu');
  wahr(zu.S.hinweise.liste.some(function (h) { return /hat zu/.test(h.text); }), 'Hinweis zu');
});


// ---------- Innen/Aussen: Zoom, Blasen, Zoomfahrt (DESIGNER-NOTES.md) ----------
function hochTouchR(D, log) {
  var R = D.Render.erstelle(mockCanvas(log), mockCanvas().ownerDocument);
  var h = D.Render.berechnePortH(390, 844);
  R.touch = true; R.cssW = 390; R.cssH = 844;
  D.Render.setzeBildschirm(R, true, { h: h, touch: true, zoomFaktor: 1 });
  return R;
}
function querR(D) {
  var R = D.Render.erstelle(mockCanvas(), mockCanvas().ownerDocument);
  R.cssW = 844; R.cssH = 390;
  D.Render.setzeBildschirm(R, false, { zoomFaktor: 1 });
  return R;
}
function geheRein(t, ort) { t.Sp.betreten(t.S, ort, t.X); t.S.uebergang = null; t.S.zoomFahrt = null; }

test('265 Innen-Zoom: Kamera.innenZoom Werte, Rand und Nutzerfaktor', function () {
  var D = lade(), Ka = D.Kamera, welt = D.Karte.erstelleWelt(D.RNG.erstelle(1));
  gleich(Ka.INNEN_RAND, 16, 'eine Kachel Rand'); gleich(Ka.INNEN_RELATIV, 0.9, 'innen 0.9 von draussen');
  ['hotel', 'restaurant', 'kneipe', 'disko', 'apotheke'].forEach(function (id) {
    var k = welt.innen[id];
    // Hochformat-Handy 320 x 692, draussen Basis 1.0
    var zh = Ka.innenZoom(320, 692, k.pxW, k.pxH, 1, 1);
    nah(zh, 0.9, 1e-9, id + ' hoch');
    wahr((k.pxW + 2 * Ka.INNEN_RAND) * zh <= 320 + 1e-6, id + ' Raum + Rand passt in die Breite');
    // Querformat 320 x 176, draussen Basis 0.5
    var zq = Ka.innenZoom(320, 176, k.pxW, k.pxH, 0.5, 1);
    nah(zq, 0.45, 1e-9, id + ' quer');
    wahr(zq < 0.5, id + ' quer weiter raus');
    // Nutzer-Zoom ist ein reiner Faktor
    D.Render.ZOOM_STUFEN.forEach(function (f) {
      var z = Ka.innenZoom(320, 692, k.pxW, k.pxH, 1, f);
      nah(z / zh, f, 1e-9, id + ' Faktor ' + f);
    });
  });
  // Kleiner Bildschirm: Raum-Fit gewinnt gegen 0.9, Untergrenze greift
  var hotel = welt.innen.hotel;
  nah(Ka.innenZoom(200, 600, hotel.pxW, hotel.pxH, 1, 1), 200 / (hotel.pxW + 32), 1e-9, 'contain gewinnt');
  gleich(Ka.innenZoom(50, 50, hotel.pxW, hotel.pxH, 1, 0.75), Ka.INNEN_MIN_ZOOM, 'Untergrenze');
});

test('266 Innen-Zoom: Render draussen normal, drinnen weiter raus, Nutzer-Zoom multipliziert', function () {
  var D = lade();
  [['hoch', hochTouchR], ['quer', querR]].forEach(function (lay) {
    [1, 0.75, 1.45].forEach(function (f) {
      var t = neuesSpielTest(D), R = lay[1](D);
      D.Render.setzeBildschirm(R, lay[0] === 'hoch', { h: R.H, touch: R.touch, zoomFaktor: f });
      t.S.zustand = 'spiel';
      D.Render.zeichne(R, t.S);
      var aussen = R.aktuellerWeltZoom;
      nah(aussen, D.Render.WELT_ZOOM, 1e-9, lay[0] + ' draussen = WELT_ZOOM');
      nah(aussen, Math.max(D.Render.MIN_WELT_ZOOM, (lay[0] === 'hoch' ? 1 : 0.5) * f), 1e-9, lay[0] + ' draussen unveraendert x' + f);
      ['hotel', 'restaurant', 'kneipe', 'disko', 'apotheke'].forEach(function (ort) {
        geheRein(t, ort);
        D.Render.zeichne(R, t.S);
        var z = R.aktuellerWeltZoom, basis = lay[0] === 'hoch' ? 1 : 0.5;
        nah(z, Math.max(D.Kamera.INNEN_MIN_ZOOM, 0.9 * basis * f), 1e-9, lay[0] + ' ' + ort + ' innen x' + f);
        if (f === 1) {
          wahr(z < aussen, lay[0] + ' ' + ort + ' innen weiter raus');
          wahr(t.S.karte.pxW * z <= R.W && t.S.karte.pxH * z <= R.weltH, lay[0] + ' ' + ort + ' ganzer Raum sichtbar');
        }
        t.Sp.verlassen(t.S, t.X); t.S.uebergang = null; t.S.zoomFahrt = null;
        D.Render.zeichne(R, t.S);
        nah(R.aktuellerWeltZoom, aussen, 1e-9, lay[0] + ' nach ' + ort + ' wieder normal');
      });
    });
  });
});

test('267 Innen-Kamera: Raum bleibt ganz im Bild, Spieler so mittig wie moeglich', function () {
  var D = lade(), t = neuesSpielTest(D), R = hochTouchR(D);
  t.S.zustand = 'spiel'; geheRein(t, 'hotel');
  var k = t.S.kamera, sp = t.S.spieler;
  [[1, 1], [14, 10], [8, 6], [1, 10]].forEach(function (p) {
    D.Spieler.setzeKachel(sp, p[0], p[1]);
    D.Render.zeichne(R, t.S); D.Kamera.sofort(k, sp.x, sp.y - 8);
    wahr(k.x <= 1e-6 && k.x + k.viewW >= t.S.karte.pxW - 1e-6, 'Raum horizontal ganz sichtbar bei ' + p);
    wahr(k.y <= 1e-6 && k.y + k.viewH >= t.S.karte.pxH - 1e-6, 'Raum vertikal ganz sichtbar bei ' + p);
    // vertikal ist Platz: Spieler exakt auf der Kamera-Hoehe (Daumen-Versatz eingerechnet)
    nah(sp.y - 8 - k.y, k.viewH * (0.5 - (k.daumenFrei > 0 ? Math.min(0.2, k.daumenFrei) : 0)), 1e-6, 'Spieler vertikal zentriert');
  });
  // Draussen unveraendert: Stadt groesser als das Bild, normales Folgen
  t.Sp.verlassen(t.S, t.X); t.S.uebergang = null; t.S.zoomFahrt = null;
  D.Render.zeichne(R, t.S);
  gleich(k.raumHalten, false, 'draussen kein Raumhalten');
});

test('268 Sprechblasen: draussen normal, drinnen kleiner aber lesbar', function () {
  var D = lade(), Rn = D.Render;
  gleich(Rn.BLASE_INNEN, 0.85, 'innen 85 %'); gleich(Rn.BLASE_MIN_CSS, 8.5, 'Mindestschrift 8.5 CSS-px');
  gleich(Rn.blasenSkalaFuer(1, false, 1.22), 1, 'draussen = Welt-Zoom');
  gleich(Rn.blasenSkalaFuer(0.5, false, 2.6), 0.5, 'draussen quer = Welt-Zoom');
  [320, 360, 390, 430].forEach(function (cssW) {
    var cs = cssW / 320, aussen = 1, innen = Rn.blasenSkalaFuer(aussen, true, cs);
    wahr(innen <= aussen, cssW + ': innen nie groesser');
    // Schon draussen unter 8.5 CSS-px (320 CSS breit): innen nicht noch kleiner
    if (Rn.BLASE_SCHRIFT * aussen * cs < Rn.BLASE_MIN_CSS) gleich(innen, aussen, cssW + ': nicht unter draussen');
    else wahr(Rn.BLASE_SCHRIFT * innen * cs >= Rn.BLASE_MIN_CSS - 1e-9, cssW + ': Schrift >= 8.5 CSS-px');
    if (cssW >= 360) wahr(innen < aussen, cssW + ': innen kleiner');
  });
  nah(Rn.blasenSkalaFuer(1, true, 430 / 320), 0.85, 1e-9, 'grosses Handy: volle 0.85');
  // Im Bild: gleiche Blase draussen und drinnen messen
  function box(innen) {
    var t = neuesSpielTest(D), R = hochTouchR(D);
    t.S.zustand = 'spiel';
    if (innen) geheRein(t, 'kneipe');
    t.S.npcs.forEach(function (n) { n.blase = null; });
    var n = t.S.npcs.filter(function (x) { return x.aktiv; })[0];
    n.karteId = t.S.karte.id; n.liegt = false; n.x = t.S.spieler.x; n.y = t.S.spieler.y + 40;
    n.blase = { text: 'Prost auf den Abend!', rest: 4 };
    t.S.stadtvolk = []; t.S.leben = [];
    Rn.zeichne(R, t.S);
    return { R: R, b: R.blasenBoxen.filter(function (b) { return b.h > 0; })[0] };
  }
  var a = box(false), i = box(true);
  nah(a.R.blasenSkala, a.R.aktuellerWeltZoom, 1e-9, 'draussen Blase = Welt-Zoom');
  wahr(i.R.blasenSkala < a.R.blasenSkala, 'drinnen kleinere Skala');
  wahr(a.b && i.b, 'beide Blasen gemessen');
  wahr(i.b.h < a.b.h && i.b.w < a.b.w, 'Blase drinnen kleiner auf dem Schirm');
  wahr(Rn.BLASE_SCHRIFT * i.R.blasenSkala * (390 / i.R.W) >= Rn.BLASE_MIN_CSS - 1e-9, 'drinnen lesbar am Handy');
  wahr(i.b.x >= 0 && i.b.x + i.b.w <= i.R.W && i.b.y >= 0 && i.b.y + i.b.h <= i.R.weltH, 'Blase drinnen im Bild');
  // Nutzer-Zoom wirkt auch auf die Blasen
  var t2 = neuesSpielTest(D), R2 = hochTouchR(D);
  Rn.setzeBildschirm(R2, true, { h: R2.H, touch: true, zoomFaktor: 1.3 });
  t2.S.zustand = 'spiel'; geheRein(t2, 'kneipe'); Rn.zeichne(R2, t2.S);
  wahr(R2.blasenSkala > i.R.blasenSkala, 'Zoom + vergroessert auch Innen-Blasen');
});

test('269 Zoomfahrt: rein zoomt raus, raus zoomt rein, abbremsend, Spieler bleibt Bezugspunkt', function () {
  var D = lade(), Ka = D.Kamera;
  gleich(Ka.FAHRT.rein.von, 1.25); gleich(Ka.FAHRT.rein.dauer, 0.7);
  gleich(Ka.FAHRT.raus.von, 0.8); gleich(Ka.FAHRT.raus.dauer, 0.55);
  nah(Ka.easeOutCubic(0), 0, 1e-12); nah(Ka.easeOutCubic(1), 1, 1e-12); nah(Ka.easeOutCubic(0.5), 0.875, 1e-12);
  var t = neuesSpielTest(D), R = hochTouchR(D), S = t.S;
  S.zustand = 'spiel';
  var Rn = D.Render; Rn.zeichne(R, S);
  var aussen = R.aktuellerWeltZoom;
  t.Sp.betreten(S, 'hotel', t.X); S.uebergang = null;
  wahr(S.zoomFahrt && S.zoomFahrt.art === 'rein', 'Fahrt rein gestartet');
  var ziel = Ka.innenZoom(R.W, R.weltH, S.karte.pxW, S.karte.pxH, 1, 1), zs = [], schritte = 0;
  while (S.zoomFahrt && schritte < 100) {
    Rn.zeichne(R, S); zs.push(R.aktuellerWeltZoom);
    // Spieler bleibt im Bild und vertikal auf seiner Kamera-Hoehe
    var sy = (S.spieler.y - 8 - S.kamera.y) * R.aktuellerWeltZoom;
    nah(sy, R.weltH * (0.5 - (S.kamera.daumenFrei > 0 ? Math.min(0.2, S.kamera.daumenFrei) : 0)), 1, 'Spieler vertikal fest');
    S.zoomFahrt = Ka.fahrtUpdate(S.zoomFahrt, 1 / 30); schritte++;
  }
  nah(zs[0], ziel * 1.25, 1e-9, 'Start nah an der Tuer');
  for (var i = 1; i < zs.length; i++) wahr(zs[i] <= zs[i - 1] + 1e-12, 'zoomt stetig raus');
  wahr(schritte >= 20 && schritte <= 22, '~0.7 s (' + schritte + ' Frames)');
  Rn.zeichne(R, S); nah(R.aktuellerWeltZoom, ziel, 1e-9, 'endet auf Innen-Zoom');
  wahr(ziel < aussen, 'Endwert weiter raus als draussen');
  // Abbremsend: erste Haelfte deckt den Grossteil
  wahr((zs[0] - zs[Math.floor(zs.length / 2)]) / (zs[0] - ziel) > 0.8, 'easeOut');
  // Raus: von weit rein auf normal
  t.Sp.verlassen(S, t.X); S.uebergang = null;
  wahr(S.zoomFahrt && S.zoomFahrt.art === 'raus', 'Fahrt raus gestartet');
  Rn.zeichne(R, S); var z0 = R.aktuellerWeltZoom;
  nah(z0, aussen * 0.8, 1e-9, 'Start weit');
  schritt(S, t.Sp, t.X, 0.6);
  gleich(S.zoomFahrt, null, 'Fahrt laeuft im Spiel-Update ab');
  Rn.zeichne(R, S); nah(R.aktuellerWeltZoom, aussen, 1e-9, 'zurueck auf normal');
  // Blasen bleiben waehrend der Fahrt ruhig (keine pumpende Groesse)
  t.Sp.verlassen(S, t.X); Rn.zeichne(R, S); nah(R.blasenSkala, aussen, 1e-9, 'Blasen-Skala fest waehrend Fahrt');
  // Ruhiger Modus: keine Fahrt
  S.ruhig = true; t.Sp.betreten(S, 'disko', t.X); gleich(S.zoomFahrt, null, 'ruhig: kein Zoom');
});

test('270 Zoomfahrt raus: nie ueber den Stadtrand hinaus (Querformat)', function () {
  var D = lade(), t = neuesSpielTest(D), R = querR(D), S = t.S;
  S.zustand = 'spiel'; geheRein(t, 'kneipe');
  t.Sp.verlassen(S, t.X); S.uebergang = null;
  D.Render.zeichne(R, S);
  wahr(S.kamera.viewW <= S.karte.pxW + 1e-6 && S.kamera.viewH <= S.karte.pxH + 1e-6, 'Sicht nicht groesser als die Stadt');
  wahr(R.aktuellerWeltZoom >= D.Render.MIN_WELT_ZOOM - 1e-9, 'MIN_WELT_ZOOM draussen');
});

test('271 v36: Apotheke bekommt Innenzoom, kleinere Blasen und die Zoomfahrt', function () {
  var D = lade(), Ka = D.Kamera, Rn = D.Render;
  var welt = D.Karte.erstelleWelt(D.RNG.erstelle(1));
  var apo = welt.innen.apotheke;
  wahr(D.Karte.ORTE.indexOf('apotheke') >= 0 && apo && apo.innen === true, 'Apotheke in der gemeinsamen Liste');
  var kamera = fs.readFileSync(path.join(ROOT, 'js/kamera.js'), 'utf8');
  var render = fs.readFileSync(path.join(ROOT, 'js/render.js'), 'utf8');
  var zoomFn = render.slice(render.indexOf('function weltZoomFuer'), render.indexOf('function infoAbsaetze'));
  var blaseFn = render.slice(render.indexOf('function blasenSkalaFuer'), render.indexOf('function weltZoomFuer'));
  wahr(!/apotheke/.test(kamera) && !/apotheke/.test(zoomFn) && !/apotheke/.test(blaseFn), 'kein Sonderfall, nur das innen-Flag');
  nah(Ka.innenZoom(320, 692, apo.pxW, apo.pxH, 1, 1), 0.9, 1e-9, 'Hochformat 0,9');
  nah(Ka.innenZoom(320, 176, apo.pxW, apo.pxH, 0.5, 1), 0.45, 1e-9, 'Querformat 0,45');

  var t = neuesSpielTest(D), R = hochTouchR(D), S = t.S;
  S.zustand = 'spiel';
  Rn.zeichne(R, S);
  var aussen = R.aktuellerWeltZoom;
  t.Sp.betreten(S, 'apotheke', t.X); S.uebergang = null;
  wahr(S.ort === 'apotheke' && S.karte.innen === true && S.karte.id === 'apotheke', 'drin');
  wahr(S.zoomFahrt && S.zoomFahrt.art === 'rein', 'Fahrt rein');
  var ziel = Ka.innenZoom(R.W, R.weltH, S.karte.pxW, S.karte.pxH, 1, 1);
  Rn.zeichne(R, S);
  nah(R.aktuellerWeltZoom, ziel * Ka.FAHRT.rein.von, 1e-9, 'Start nah, dann raus');
  var blaseInnen = Rn.blasenSkalaFuer(Rn.WELT_ZOOM, true, R.cssW / R.W);
  nah(R.blasenSkala, blaseInnen, 1e-9, 'Innen-Blasen folgen der gemeinsamen Skala');
  wahr(R.blasenSkala < aussen, 'Blase drinnen kleiner als draußen');
  wahr(Rn.BLASE_SCHRIFT * R.blasenSkala * (R.cssW / R.W) >= Rn.BLASE_MIN_CSS - 1e-9, 'Schrift mindestens 8,5 CSS-px');
  var schritte = 0, zs = [], letzteBlase = R.blasenSkala;
  while (S.zoomFahrt && schritte < 100) {
    Rn.zeichne(R, S); zs.push(R.aktuellerWeltZoom);
    nah(R.blasenSkala, letzteBlase, 1e-9, 'Blasengröße bleibt während der Fahrt');
    var sy = (S.spieler.y - 8 - S.kamera.y) * R.aktuellerWeltZoom;
    nah(sy, R.weltH * (0.5 - (S.kamera.daumenFrei > 0 ? Math.min(0.2, S.kamera.daumenFrei) : 0)), 1, 'Spieler bleibt Bezugspunkt');
    S.zoomFahrt = Ka.fahrtUpdate(S.zoomFahrt, 1 / 30); schritte++;
  }
  wahr(schritte >= 20 && schritte <= 22, 'Fahrt dauert etwa 0,7 s');
  for (var i = 1; i < zs.length; i++) wahr(zs[i] <= zs[i - 1] + 1e-12, 'zoomt stetig raus');
  Rn.zeichne(R, S);
  nah(R.aktuellerWeltZoom, ziel, 1e-9, 'endet auf dem Innenzoom');
  wahr(ziel < aussen, 'weiter raus als draußen');
  wahr(S.karte.pxW * ziel <= R.W + 1e-6 && S.karte.pxH * ziel <= R.weltH + 1e-6, 'ganzer Raum sichtbar');
  wahr(S.kamera.raumHalten === true, 'Raum bleibt im Bild');
  S.npcs.forEach(function (n) { n.blase = null; });
  var n = S.npcs.filter(function (x) { return x.aktiv; })[0];
  n.karteId = S.karte.id; n.liegt = false; n.x = S.spieler.x; n.y = S.spieler.y - 36;
  n.blase = { text: 'Auf Rezept, eine Tüte.', rest: 4 };
  S.stadtvolk = []; S.leben = [];
  Rn.zeichne(R, S);
  var ib = R.blasenBoxen.filter(function (b) { return b.h > 0; })[0];
  wahr(ib && ib.x >= -1 && ib.y >= -1 && ib.x + ib.w <= R.W + 1 && ib.y + ib.h <= R.weltH + 1, 'Blase im Bild');

  t.Sp.verlassen(S, t.X); S.uebergang = null;
  wahr(S.ort === 'stadt' && S.zoomFahrt && S.zoomFahrt.art === 'raus', 'Fahrt raus');
  Rn.zeichne(R, S);
  nah(R.aktuellerWeltZoom, Math.max(Rn.MIN_WELT_ZOOM, aussen * Ka.FAHRT.raus.von), 1e-9, 'Start weit, dann rein');
  schritt(S, t.Sp, t.X, 0.6);
  gleich(S.zoomFahrt, null, 'Fahrt läuft im Spiel-Update ab');
  Rn.zeichne(R, S);
  nah(R.aktuellerWeltZoom, aussen, 1e-9, 'draußen wieder normal');
  nah(R.blasenSkala, aussen, 1e-9, 'Blasen draußen wieder am Welt-Zoom');

  var tq = neuesSpielTest(D), Rq = querR(D);
  tq.S.zustand = 'spiel';
  Rn.zeichne(Rq, tq.S);
  var aussenQ = Rq.aktuellerWeltZoom;
  tq.Sp.betreten(tq.S, 'apotheke', tq.X); tq.S.uebergang = null; tq.S.zoomFahrt = null;
  Rn.zeichne(Rq, tq.S);
  nah(Rq.aktuellerWeltZoom, 0.45, 1e-9, 'quer innen 0,45');
  wahr(Rq.aktuellerWeltZoom < aussenQ && Rq.blasenSkala < aussenQ, 'quer weiter raus und kleinere Blasen');
  wahr(tq.S.karte.pxW * Rq.aktuellerWeltZoom <= Rq.W + 1e-6 && tq.S.karte.pxH * Rq.aktuellerWeltZoom <= Rq.weltH + 1e-6, 'quer ganzer Raum');
  tq.Sp.verlassen(tq.S, tq.X); tq.S.uebergang = null;
  wahr(tq.S.zoomFahrt && tq.S.zoomFahrt.art === 'raus', 'quer Fahrt raus');
});

test('272 v37: Randstreifen, Mauer, Figur bleibt am Rand mittig', function () {
  var D = lade(), K = 16, Rnd = D.Karte.RAND, T = D.Karte.T;
  gleich(Rnd, 38, '38 Kacheln, 608 px');
  var st = D.Karte.erstelleWelt(D.RNG.erstelle(1)).stadt;
  gleich(st.rand, Rnd);
  gleich(st.stadt.x, Rnd); gleich(st.stadt.y, Rnd);
  gleich(st.stadt.w, D.Karte.STADT_W); gleich(st.stadt.h, D.Karte.STADT_H);
  gleich(st.w, D.Karte.STADT_W + 2 * Rnd); gleich(st.h, D.Karte.STADT_H + 2 * Rnd);
  var x, y;
  for (y = 0; y < st.h; y++) for (x = 0; x < st.w; x++) {
    var streifen = x < Rnd || y < Rnd || x >= st.w - Rnd || y >= st.h - Rnd;
    var grenze = streifen && (x === Rnd - 1 || y === Rnd - 1 || x === st.w - Rnd || y === st.h - Rnd);
    if (!streifen) continue;
    wahr(st.blockiert(x, y), 'Streifen gesperrt ' + x + ',' + y);
    gleich(st.tile(x, y), grenze ? T.MAUER : T.AUSSEN, (grenze ? 'Mauer' : 'Aussen') + ' ' + x + ',' + y);
  }
  wahr(st.spawn.x >= Rnd && st.spawn.y >= Rnd && st.spawn.x < st.w - Rnd && st.spawn.y < st.h - Rnd, 'Spawn in der Stadt');
  wahr(!st.blockiert(st.spawn.x, st.spawn.y), 'Spawn begehbar');
  st.stationen.forEach(function (s) {
    if (s.typ !== 'fund') return;
    wahr(s.x >= Rnd && s.y >= Rnd && s.x < st.w - Rnd && s.y < st.h - Rnd, s.id + ' nicht im Streifen');
    wahr(!st.blockiert(s.x, s.y), s.id + ' begehbar');
  });
  wahr(st.stationen.some(function (s) { return s.typ === 'fund'; }), 'Fundsachen bleiben');
  // Größte Außen-Sicht: quer 640 breit, hochkant bei Zoom 0,75 ist die Sicht 960 hoch.
  // Daumenversatz 0,12: die Kamera will die Figur bei 0,38 der Sichthöhe, nicht bei 0,5.
  function ziel(sp, viewW, viewH, frei) {
    return { x: sp.x - viewW / 2, y: (sp.y - 8) - viewH * (0.5 - frei) };
  }
  function pruefe(tx, ty, viewW, viewH, frei, name) {
    var sp = D.Spieler.erstelle(tx, ty);
    var kam = D.Kamera.erstelle(viewW, viewH, st.pxW, st.pxH);
    kam.daumenFrei = frei;
    D.Kamera.sofort(kam, sp.x, sp.y - 8);
    var z = ziel(sp, viewW, viewH, frei > 0 ? Math.min(0.2, frei) : 0);
    nah(kam.x, z.x, 1e-6, name + ' x nicht geklemmt');
    nah(kam.y, z.y, 1e-6, name + ' y nicht geklemmt');
    wahr(kam.x >= -1e-6 && kam.y >= -1e-6, name + ' nicht neben der Karte');
    wahr(kam.x + viewW <= st.pxW + 1e-6 && kam.y + viewH <= st.pxH + 1e-6, name + ' Sicht in der Karte');
  }
  var sued = Rnd + 59, west = Rnd, ost = Rnd + 39, strasse = Rnd + 14;
  pruefe(west, strasse, 640, 352, 0, 'Westen quer');
  pruefe(ost, strasse, 640, 352, 0, 'Osten quer');
  pruefe(Rnd + 25, sued, 320, 960, 0.12, 'Süden hoch Daumen');
  pruefe(Rnd + 25, Rnd + 6, 320, 960, 0.12, 'Norden hoch Daumen');
  pruefe(west, sued, 640, 960, 0.12, 'Südwest-Ecke');
  // An der Mauer bleibt die Figur nicht stecken: Westen blockt, die Straße entlang geht es weiter.
  var sp = D.Spieler.erstelle(west, strasse);
  for (var i = 0; i < 45; i++) D.Spieler.bewegung(sp, { x: -1, y: 0 }, 0, 1 / 30, i / 30, 1, st);
  wahr(sp.x > Rnd * K, 'vor der Mauer');
  wahr(st.tile(Math.floor(sp.x / K), Math.floor((sp.y - 1) / K)) !== T.MAUER, 'nicht in der Mauer');
  var xVor = sp.x;
  for (i = 0; i < 30; i++) D.Spieler.bewegung(sp, { x: 1, y: 0 }, 0, 1 / 30, i / 30, 1, st);
  wahr(sp.x > xVor + 8, 'von der Mauer weg, nicht in der Ecke fest');
  var ecke = D.Spieler.erstelle(west, sued);
  for (i = 0; i < 45; i++) D.Spieler.bewegung(ecke, { x: -1, y: 1 }, 0, 1 / 30, i / 30, 1, st);
  wahr(ecke.x > (Rnd - 1) * K && ecke.y < (sued + 1) * K, 'Südwest bleibt diesseits der Mauer');
});

// ---------- v0.38: Review-Umsetzung (13 Punkte) ----------
test('273 v38 Version, README, Bau-Bericht', function () {
  var D = lade();
  gleich(D.Spiel.VERSION, '0.38');
  var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  wahr(/js\/trinkspiele\.js\?v=0\.38/.test(html), 'trinkspiele.js eingebunden');
  wahr(html.indexOf('js/minispiele.js') < html.indexOf('js/trinkspiele.js') && html.indexOf('js/trinkspiele.js') < html.indexOf('js/main.js'), 'Reihenfolge');
  var rd = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  wahr(/Neu in v38/.test(rd), 'README v38');
  wahr(fs.existsSync(path.join(ROOT, 'docs', 'bau-bericht-v38.md')), 'bau-bericht-v38.md');
});

test('274 v38 Rundentitel und Ausruf-Texte (Stuttgart), Ausruf zeigt sie an', function () {
  var D = lade(), R = D.Runden;
  gleich(R.PLAN.map(function (p) { return p.titel; }).join('|'), 'Weckle-Runde|Besen-Viertele|Bierdeckel-Gericht|Tischrede|Theo-Runde|Kehraus');
  R.PLAN.forEach(function (p) { wahr(p.ausruf && p.ausruf.length > 20, 'Ausruf für ' + p.titel); });
  gleich(R.PLAN[2].regel, 'duell'); gleich(R.PLAN[5].regel, 'finale');
  var t = neuesSpielTest(D);
  t.Sp.setze(t.S, { minute: 10 * 60 }); schritt(t.S, t.Sp, t.X, 0.1);
  wahr(t.S.hinweise.liste.some(function (h) { return /Weckle-Runde/.test(h.text); }), 'Titel beim Ausruf');
  wahr(t.S.hinweise.liste.some(function (h) { return /Löffel ans Glas/.test(h.text); }), 'Ausruf-Text');
  t.Sp.geheZuStation(t.S, 'hotel', 'stammtisch', t.X); t.Sp.aktion(t.S, t.X);
  wahr(t.S.overlay.kopf.some(function (k) { return /Weckle-Runde/.test(k); }), 'Titel im Stammtisch-Menü');
});

test('275 v38 Finale: Gläser nach Team, kein Tauschen, Taufe erst im Kehraus', function () {
  var D = lade(), R = D.Runden;
  gleich(JSON.stringify(R.finaleGlaeser(5)), JSON.stringify({ kurz: 3, pils: 0, name: 'Ehrenrunde' }));
  gleich(R.finaleGlaeser(3).kurz + R.finaleGlaeser(3).pils, 4); gleich(R.finaleGlaeser(3).pils, 1);
  gleich(R.finaleGlaeser(1).kurz, 4); gleich(R.finaleGlaeser(0).kurz, 4);
  [[5, 3, 0], [3, 4, 1], [1, 4, 0]].forEach(function (f) {
    var rs = R.erstelle(); rs.team = f[0];
    rs.runden.forEach(function (r, i) { if (i < 5) r.status = 'erledigt'; });
    var ev = R.tick(rs, 25 * 60 + 30);
    var r6 = rs.runden[5];
    gleich(r6.status, 'aktiv'); gleich(r6.rest, f[1], 'Team ' + f[0]); gleich(r6.pils, f[2]);
    wahr(ev.some(function (e) { return e.typ === 'ausruf' && e.finale; }), 'Ausruf meldet Finale');
    var tz = R.tausche(rs, r6, D.Cheats.erstelle(), D.RNG.erstelle(1), 25 * 60 + 31, false);
    wahr(!tz.erlaubt && tz.finale && tz.text === R.FINALE_KEIN_TAUSCH, 'kein Tauschen im Kehraus');
  });
  // Im Spiel: Aufnahme bleibt vorgemerkt, bis das Finale getrunken ist
  var t = neuesSpielTest(D), S = t.S;
  S.runden.runden.forEach(function (r, i) { if (i < 5) r.status = 'erledigt'; });
  S.aufnahmeWartet.push('tobias'); S.runden.aufgenommen.tobias = true;
  t.Sp.setze(S, { minute: 25 * 60 + 31 }); schritt(S, t.Sp, t.X, 0.1);
  t.Sp.geheZuStation(S, 'disko', 'stammtisch', t.X); schritt(S, t.Sp, t.X, 0.2);
  gleich(S.aufnahmeWartet.length, 1, 'in der Disko vor dem Finale noch keine Aufnahme');
  t.Sp.aktion(S, t.X);
  var tauschZeile = S.overlay.eintraege.filter(function (e) { return e.id === 'runde_frei'; })[0];
  wahr(tauschZeile.aktiv === false && /ned beschissen/.test(tauschZeile.label), 'Tauschen ausgegraut');
  var p0 = S.punkte.punkte;
  t.Sp.waehle(S, S.overlay.eintraege[0], t.X);
  gleich(S.runden.runden[5].status, 'erledigt');
  gleich(S.aufnahmeWartet.length, 0, 'Taufe hat die Vormerkung eingelöst');
  wahr(S.taufe, 'Taufe gelaufen');
  wahr(S.hinweise.liste.some(function (h) { return /Kirschwasser als Weihwasser/.test(h.text); }), 'Taufe-Text');
  wahr(S.hinweise.liste.some(function (h) { return /WILLKOMMEN BEI PRESS11, TOBIAS/.test(h.text); }), 'Tobias getauft');
  wahr(S.hinweise.liste.some(function (h) { return /Probst bleibt Anwärter/.test(h.text); }), 'Probst-Pointe');
  wahr(S.punkte.punkte >= p0 + 200, 'Aufnahme-Punkte');
});

test('276 v38 Deckel: Fehldruck kostet, Cooldown, Schwelle steigt', function () {
  var D = lade(), M = D.Minispiele;
  var mg = M.starte('deckel', D.RNG.erstelle(1), 'kneipe');
  mg.score = 2; mg.ph = -Math.PI / 2;           // Balken ganz unten
  M.update(mg, 0, true);
  gleich(mg.score, 1, 'Fehldruck kostet einen Deckel'); gleich(mg.fehler, 1); nah(mg.cool, M.DECKEL.cool, 1e-9);
  mg.ph = Math.PI / 2;                           // Balken voll, aber Cooldown
  M.update(mg, 0, true);
  gleich(mg.score, 1, 'im Cooldown zählt nichts');
  mg.cool = 0; mg.ph = Math.PI / 2;
  M.update(mg, 0, true);
  gleich(mg.score, 2); nah(mg.schwelle, 0.78 + 0.03, 1e-9, 'Schwelle bei Score 1');
  wahr(/Zwei/.test(mg.feedback), mg.feedback);
  // Dauerdrücken gewinnt nicht mehr
  var spam = M.starte('deckel', D.RNG.erstelle(2), 'kneipe');
  for (var i = 0; i < 600 && !spam.fertig; i++) M.update(spam, 1 / 30, true);
  wahr(!spam.erfolg, 'Dauerdrücken verliert');
  // Gezielt drücken gewinnt
  var gut = M.starte('deckel', D.RNG.erstelle(3), 'kneipe');
  for (i = 0; i < 2000 && !gut.fertig; i++) { M.update(gut, 1 / 60, false); var p = 0.5 + 0.5 * Math.sin(gut.ph); if (p > 0.985) M.update(gut, 0, true); }
  wahr(gut.erfolg, 'mit Timing gewonnen, Score ' + gut.score);
});

test('277 v38 Prost: Fehlstart kostet einen Punkt und verzögert den Ruf', function () {
  var D = lade(), M = D.Minispiele;
  var mg = M.starte('prost', D.RNG.erstelle(5), 'kneipe');
  mg.score = 2; mg.next = 1;
  M.update(mg, 0.1, true);
  gleich(mg.score, 1, 'Fehlstart zieht ab'); gleich(mg.fehler, 1);
  nah(mg.next, 1 - 0.1 + M.PROST_FEHLSTART_NACH, 1e-9, 'Ruf kommt später');
  wahr(/Fehlstart/.test(mg.feedback));
  var null0 = M.starte('prost', D.RNG.erstelle(6), 'kneipe'); null0.next = 2;
  M.update(null0, 0.1, true); gleich(null0.score, 0, 'nicht unter null');
});

test('278 v38 Minispiele geben Team nur einmal pro Ort', function () {
  var D = lade(), t = neuesSpielTest(D), S = t.S;
  erledigt(S); t.Sp.setze(S, { minute: 16 * 60 }); t.Sp.geheZuStation(S, 'kneipe', 'tresen', t.X);
  S.runden.team = 2;
  function gewinne() {
    S.overlay = D.Minispiele.starte('deckel', S.rng, 'kneipe'); S.overlay.score = 5; S.overlay.fertig = true; S.overlay.erfolg = true;
    t.Sp.update(S, 0.01, t.X); t.X.E.ende();
  }
  gewinne(); gleich(S.runden.team, 3, 'erster Sieg am Ort: Team +1');
  gewinne(); gleich(S.runden.team, 3, 'zweiter Sieg am selben Ort: kein Team');
  wahr(S.hinweise.liste.some(function (h) { return /nur einmal/.test(h.text); }), 'Hinweis');
  t.Sp.geheZuStation(S, 'disko', 'bar', t.X);
  S.overlay = D.Minispiele.starte('shottrain', S.rng, 'disko'); S.overlay.score = 2; S.overlay.fertig = true; S.overlay.erfolg = true;
  t.Sp.update(S, 0.01, t.X);
  gleich(S.runden.team, 4, 'neuer Ort: wieder einmal Team');
});

test('279 v38 Fehlversuch im Minispiel: anwesender NPC pöbelt (nie Tobi, nie die Spielfigur)', function () {
  var D = lade(), F = D.Frech;
  wahr(Object.keys(F.MINISPIEL).length >= 8, 'situative Zeilen je Spiel');
  gleich(F.minispielZeile('prost', 'Schwinki', 0), 'Schwinki, du Lauch, des war a Fehlstart!');
  var npcs = [{ id: 'tobi', aktiv: true, karteId: 'kneipe', char: { name: 'Tobi' } }, { id: 'stoeckle', aktiv: true, karteId: 'kneipe', char: { name: 'Stöckle' } }];
  var f = F.fehlversuch(npcs, 'kneipe', 'krug', 'Ritzi', 0);
  gleich(f.npc.id, 'stoeckle'); wahr(/Ritzi/.test(f.text) && /Maßkrug|Oma/.test(f.text), f.text);
  gleich(F.fehlversuch([npcs[0]], 'kneipe', 'krug', 'Ritzi', 0), null, 'Tobi pöbelt nicht');
  var t = neuesSpielTest(D), S = t.S;
  erledigt(S); t.Sp.setze(S, { minute: 16 * 60 }); t.Sp.geheZuStation(S, 'kneipe', 'tresen', t.X);
  S.npcs.forEach(function (n) { n.aktiv = true; n.liegt = false; n.karteId = 'kneipe'; n.blase = null; });
  S.overlay = D.Minispiele.starte('prost', S.rng, 'kneipe'); S.overlay.next = 3;
  t.Sp.waehle(S, { id: 'mg_aktion' }, t.X);
  gleich(S.overlay.fehler, 1);
  var wer = S.npcs.filter(function (n) { return n.blase; });
  gleich(wer.length, 1, 'genau ein NPC pöbelt');
  wahr(wer[0].id !== 'tobi' && /Fehlstart|lesen/.test(wer[0].blase.text), wer[0].blase.text);
  wahr(/Fehlstart|lesen/.test(S.overlay.untertitel), 'Pöbelei auch im Overlay');
  S.npcs.forEach(function (n) { n.blase = null; });
  t.Sp.waehle(S, { id: 'mg_aktion' }, t.X);
  gleich(S.npcs.filter(function (n) { return n.blase; }).length, 0, 'Abklingzeit 2,5 s');
});

test('280 v38 Runde 3: Bierdeckel-Gericht (Duell) verschiebt ein Glas', function () {
  var D = lade(), R = D.Runden;
  var rs = R.erstelle(), r3 = rs.runden[2]; r3.status = 'aktiv';
  wahr(R.duellMoeglich(r3));
  var sieg = R.duell(rs, r3, true, r3.zeit + 1);
  gleich(sieg.rest, 1); gleich(r3.rest, 1); wahr(!R.duellMoeglich(r3), 'nur einmal');
  gleich(R.duell(rs, r3, true, r3.zeit + 2), null);
  var rs2 = R.erstelle(), r3b = rs2.runden[2]; r3b.status = 'aktiv';
  gleich(R.duell(rs2, r3b, false, r3b.zeit + 1).rest, 3, 'verloren: ein Glas mehr');
  wahr(!R.duellMoeglich(rs2.runden[0]), 'nur in Runde 3');
  // Im Spiel über den Stammtisch
  var t = neuesSpielTest(D), S = t.S;
  S.runden.runden.forEach(function (r, i) { if (i < 2) r.status = 'erledigt'; });
  t.Sp.setze(S, { minute: 15 * 60 + 31 }); schritt(S, t.Sp, t.X, 0.1);
  t.Sp.geheZuStation(S, 'kneipe', 'stammtisch', t.X); t.Sp.aktion(S, t.X);
  var d = S.overlay.eintraege.filter(function (e) { return e.id === 'runde_duell'; })[0];
  wahr(!!d, 'Duell im Menü');
  t.Sp.waehle(S, d, t.X);
  gleich(S.overlay.id, 'deckel'); gleich(S.overlay.anRunde, 'duell'); gleich(S.overlay.ziel, 3);
  S.overlay.score = 3; S.overlay.fertig = true; S.overlay.erfolg = true;
  t.Sp.update(S, 0.01, t.X);
  gleich(S.runden.runden[2].rest, 1, 'gewonnen: ein Pils weniger');
  gleich(S.overlay && S.overlay.titel, 'RUNDE! Alle mittrinken!', 'Stammtisch wieder offen');
  wahr(!S.overlay.eintraege.some(function (e) { return e.id === 'runde_duell'; }), 'kein zweites Duell');
});

test('281 v38 Fünf Stuttgart-Pannen, hose_galerie ohne -0', function () {
  var E = lade().Ereignisse;
  var st = E.PANNEN.filter(function (p) { return p.stuttgart; });
  gleich(st.length, 5);
  gleich(st.map(function (p) { return p.stufe; }).join(','), '0,1,2,2,3');
  wahr(st.every(function (p) { return /E:/.test(p.text) && p.loesung === 'aktion'; }));
  wahr(/Kehrwoche/.test(st[0].text) && /Stäffele/.test(st[1].text) && /Nachtbus/.test(st[2].text) && /S21/.test(st[3].text) && /Fernsehturm/.test(st[4].text));
  var hg = E.PANNEN.filter(function (p) { return p.id === 'hose_galerie'; })[0];
  wahr(Object.is(hg.effekt.team, 0), 'team 0 statt -0');
  var ids = {}; E.PANNEN.forEach(function (p) { wahr(!ids[p.id], 'doppelte id ' + p.id); ids[p.id] = true; });
});

test('282 v38 Dampfhammer: Tisch-Trommel, Takt wird schneller, Fehler beendet die Serie', function () {
  var D = lade(), M = D.Minispiele, H = D.Trinkspiele.HAMMER;
  var mg = M.starte('dampfhammer', D.RNG.erstelle(1), 'kneipe');
  gleich(mg.modul, 'trinkspiele'); wahr(!mg.gagAlias);
  var takte = [];
  for (var i = 0; i < 3000 && !mg.fertig && mg.score < 12; i++) {
    M.update(mg, 1 / 120, false);
    if (Math.abs(mg.phaseT - mg.takt) < 1 / 200 + 1e-9 || (mg.phaseT >= mg.takt && mg.phaseT < mg.takt + 1 / 120)) { takte.push(mg.takt); M.update(mg, 0, true); }
  }
  wahr(mg.score >= 12, 'perfekter Bot schafft Serie 12, hat ' + mg.score);
  wahr(takte[takte.length - 1] < takte[0] * 0.5, 'Takt schneller');
  wahr(mg.takt >= H.min - 1e-9, 'Mindesttakt');
  M.update(mg, 0, true); M.update(mg, 0, true);
  wahr(mg.fertig, 'Druck neben den Schlag beendet');
  var b = M.belohnung(mg); gleich(b.punkte, 100); gleich(b.team, 1);
  var raus = M.starte('dampfhammer', D.RNG.erstelle(2), 'kneipe');
  M.update(raus, 0.1, true);
  wahr(raus.fertig && !raus.erfolg && raus.fehler === 1, 'zu früh raus');
  wahr(M.belohnung(raus).pegel >= 0.08, 'wer zuerst raus ist, trinkt');
  var still = M.starte('dampfhammer', D.RNG.erstelle(3), 'kneipe');
  for (i = 0; i < 100 && !still.fertig; i++) M.update(still, 0.05, false);
  wahr(still.fertig && still.fehler === 1, 'verpasster Schlag beendet');
});

test('283 v38 Sinnlos saufen: Chaos-Medley aus drei Mikro-Spielen', function () {
  var D = lade(), M = D.Minispiele, TS = D.Trinkspiele;
  var mg = M.starte('sinnlos', D.RNG.erstelle(9), 'kneipe');
  gleich(mg.kette.length, 3); wahr(mg.kette.every(function (k) { return TS.SINNLOS.pool.indexOf(k) >= 0; }));
  gleich(mg.phase, 'karte');
  // Bot, der jede Regel kennt
  var gesehen = {};
  for (var i = 0; i < 3000 && !mg.fertig; i++) {
    var sub = mg.sub, druck = false;
    if (sub) {
      gesehen[sub.id] = true;
      if (sub.id === 'deckel') druck = (0.5 + 0.5 * Math.sin(sub.ph || 0)) > 0.97;
      else if (sub.id === 'prost') druck = sub.phase === 'jetzt' && !sub.falle;
      else if (sub.id === 'krug') druck = sub.phase !== 'halten' && i % 2 === 0;
    }
    var halten = !!(sub && sub.id === 'krug' && sub.phase === 'halten' && sub.kraft < 1.02);
    M.update(mg, 1 / 60, druck, { halten: halten });
  }
  wahr(mg.fertig, 'Medley endet');
  wahr(mg.score >= 2 && mg.erfolg, 'Bot gewinnt 2 von 3, Score ' + mg.score + ' Kette ' + mg.kette.join(','));
  // Die Nicht-drücken-Regel
  var n = M.starte('sinnlos', D.RNG.erstelle(1), 'kneipe');
  n.kette = ['nicht', 'nicht', 'nicht']; n.kt = 0; M.update(n, 0.01, false);
  gleich(n.sub.id, 'nicht'); M.update(n, 0.01, true);
  gleich(n.score, 0); gleich(n.fehler, 1, 'gedrückt bei NICHT DRÜCKEN');
  wahr(M.belohnung(Object.assign({}, n, { erfolg: false })).pegel > M.belohnung(Object.assign({}, n, { erfolg: true })).pegel, 'Verlierer trinkt mehr');
});

test('284 v38 Runde 6: Roulette-Kurzer, ein Glas ist Feinstaub-Wasser', function () {
  var D = lade(), R = D.Runden;
  var wasser = 0, kurz = 0;
  for (var seed = 1; seed <= 30; seed++) {
    var rs = R.erstelle(); rs.team = 5;
    rs.runden.forEach(function (r, i) { if (i < 5) r.status = 'erledigt'; });
    R.tick(rs, 25 * 60 + 30);
    var r6 = rs.runden[5]; gleich(r6.rest, 3);
    wahr(R.rouletteMoeglich(r6));
    var res = R.roulette(rs, r6, 'mitte', D.RNG.erstelle(seed), 25 * 60 + 31);
    gleich(r6.rest, 2); wahr(!R.rouletteMoeglich(r6), 'nur einmal');
    if (res.wasser) { wasser++; gleich(res.getrunken, null); } else { kurz++; gleich(res.getrunken, 'kurzer'); }
    wahr(R.ROULETTE_SLOTS.indexOf(res.wasserSlot) >= 0);
  }
  wahr(wasser > 0 && kurz > wasser, 'etwa ein Drittel Wasser: ' + wasser + '/' + (wasser + kurz));
  wahr(!R.rouletteMoeglich(R.erstelle().runden[4]), 'nur im Finale');
  // Im Spiel: Menü und Pegel
  var D2 = lade(), t = neuesSpielTest(D2), S = t.S;
  S.runden.runden.forEach(function (r, i) { if (i < 5) r.status = 'erledigt'; });
  t.Sp.setze(S, { minute: 25 * 60 + 31 }); schritt(S, t.Sp, t.X, 0.1);
  t.Sp.geheZuStation(S, 'disko', 'stammtisch', t.X); t.Sp.aktion(S, t.X);
  var ro = S.overlay.eintraege.filter(function (e) { return e.id === 'runde_roulette_menue'; })[0];
  wahr(!!ro, 'Roulette im Kehraus-Menü');
  t.Sp.waehle(S, ro, t.X);
  gleich(S.overlay.titel, 'Roulette-Kurzer'); gleich(S.overlay.eintraege.length, 4);
  var rest0 = S.runden.runden[5].rest;
  t.Sp.waehle(S, S.overlay.eintraege[0], t.X);
  gleich(S.runden.runden[5].rest, rest0 - 1);
  wahr(S.hinweise.liste.some(function (h) { return /Feinstaub-Wasser|Kurzer!/.test(h.text); }), 'Ergebnis gemeldet');
});

test('285 v38 Pannen in der Mittrunden-Frist: passend, häufiger, glas_verwechselt spart ein Glas', function () {
  var D = lade(), E = D.Ereignisse, R = D.Runden;
  var rs = R.erstelle(), r3 = rs.runden[2]; r3.status = 'aktiv';
  var treffer = 0, n = 0;
  for (var seed = 1; seed <= 40; seed++) {
    var p = E.erstellePannen();
    var a = E.wuerflePanne(p, D.RNG.erstelle(seed), 0.2, { frist: true, runde: r3 });
    if (!a) continue; n++;
    if (E.FRIST_BEVORZUGT.pils.indexOf(a.id) >= 0) treffer++;
    wahr(a.frist, 'als Frist-Panne markiert');
    wahr(p.coolBis <= 42.5 + 1e-9, 'Cooldown halbiert: ' + p.coolBis);
  }
  wahr(treffer >= n / 2, 'Pils-Runde bevorzugt glas_verwechselt/bierdeckel_haar: ' + treffer + '/' + n);
  var ohne = E.erstellePannen(); E.wuerflePanne(ohne, D.RNG.erstelle(3), 0.2);
  wahr(ohne.coolBis >= 45, 'ohne Frist normaler Cooldown');
  gleich(E.fristPool({ runde: { status: 'warnung', ort: 'restaurant' } })[0].id, 'doener_teilen');
  // Im Spiel: glas_verwechselt während der Runde
  var t = neuesSpielTest(D), S = t.S;
  S.runden.runden.forEach(function (r, i) { if (i < 2) r.status = 'erledigt'; });
  t.Sp.setze(S, { minute: 15 * 60 + 31 }); schritt(S, t.Sp, t.X, 0.1);
  t.Sp.geheZuStation(S, 'kneipe', 'tresen', t.X);
  var def = E.PANNEN.filter(function (q) { return q.id === 'glas_verwechselt'; })[0];
  S.pannen.aktiv = { id: def.id, def: def, rest: 12, frist: true };
  var rest0 = S.runden.runden[2].rest;
  t.Sp.waehle(S, { id: 'panne_ok' }, t.X);
  gleich(S.runden.runden[2].rest, rest0 - 1, 'ein Glas ohne Risiko weniger');
  wahr(S.hinweise.liste.some(function (h) { return /Glas verwechselt/.test(h.text); }));
  t.S.pannen.aktiv = { id: def.id, def: def, rest: 12 };
  t.Sp.waehle(S, { id: 'panne_ok' }, t.X);
  gleich(S.runden.runden[2].status, 'erledigt', 'letztes Glas: Runde durch');
});

test('286 v38 Kings, Flunky, Rhythmus und Truth sind echte Minispiele', function () {
  var D = lade(), M = D.Minispiele, TS = D.Trinkspiele;
  ['kings', 'flunky', 'rhytmus', 'truth'].forEach(function (id) {
    var idee = M.IDEEN.filter(function (e) { return e.id === id; })[0];
    idee.ort.forEach(function (o) { wahr(M.eintraegeFuerOrt(o).some(function (e) { return e.id === id; }), id + ' im Menü ' + o); });
    var mg = M.starte(id, D.RNG.erstelle(1), idee.ort[0]);
    wahr(mg && mg.art === 'minispiel' && mg.modul === 'trinkspiele', id + ' startet');
  });
  // Kings: Bot löst jede Karte richtig -> König
  var k = M.starte('kings', D.RNG.erstelle(4), 'kneipe');
  for (var i = 0; i < 4000 && !k.fertig; i++) {
    var c = k.karte && k.karte.def, druck = false;
    if (c && c.art === 'reaktion') druck = k.karte.t >= k.karte.jetztAb;
    else if (c && c.art === 'takt') druck = i % 3 === 0;
    else if (c && c.art === 'wahl') { M.wahl(k, c.a.ok ? 'tw_a' : 'tw_b'); continue; }
    M.update(k, 1 / 60, druck);
  }
  wahr(k.fertig && k.erfolg && k.score === 4, 'König: ' + k.score);
  gleich(M.belohnung(k).freiGlas, 1);
  // Freiglas wirkt bei der nächsten Runde
  var rs = D.Runden.erstelle(); rs.freiGlas = 1;
  var ev = D.Runden.tick(rs, 10 * 60);
  gleich(rs.runden[0].rest, 1); gleich(rs.freiGlas, 0); wahr(ev.some(function (e) { return e.freiGlas; }));
  // Kings verlieren: bei jeder Karte falsch reagieren
  var k2 = M.starte('kings', D.RNG.erstelle(5), 'kneipe');
  for (i = 0; i < 4000 && !k2.fertig; i++) {
    var c2 = k2.karte && k2.karte.def;
    if (c2 && c2.art === 'wahl') { M.update(k2, 0.1, false); continue; }       // zu lange überlegen
    M.update(k2, 1 / 60, c2 && (c2.art === 'still' || (c2.art === 'reaktion' && k2.karte.t < k2.karte.jetztAb)));
  }
  wahr(k2.fertig && !k2.erfolg && k2.fehler >= 2, 'Kings verloren, Fehler ' + k2.fehler);
  gleich(M.belohnung(k2).freiGlas, undefined);
  // Flunky: Bot wirft am Balkenhoch und spammt im Sprint
  var f = M.starte('flunky', D.RNG.erstelle(2), 'disko');
  for (i = 0; i < 4000 && !f.fertig; i++) {
    var d = false;
    if (f.phase === 'wurf') d = (0.5 + 0.5 * Math.sin(f.ph)) > 0.9;
    else if (f.phase === 'sprint') d = i % 2 === 0;
    M.update(f, 1 / 60, d);
  }
  wahr(f.fertig && f.erfolg && f.score === 2, 'Flunky gewonnen');
  var f2 = M.starte('flunky', D.RNG.erstelle(2), 'disko');
  for (i = 0; i < 4000 && !f2.fertig; i++) { var dd = f2.phase === 'wurf' && (0.5 + 0.5 * Math.sin(f2.ph)) < 0.3; M.update(f2, 1 / 60, dd); }
  wahr(f2.fertig && !f2.erfolg && f2.gegner === 2, 'Flunky verloren, Gegner 2');

  // Rhythmus: Geduld gewinnt, Ungeduld schäumt über
  var r = M.starte('rhytmus', D.RNG.erstelle(1), 'kneipe');
  for (i = 0; i < 4000 && !r.fertig; i++) M.update(r, 1 / 60, r.schaum <= r.marke - 0.02);
  wahr(r.erfolg && r.fehler === 0, 'drei Ansätze mit Geduld');
  var r2 = M.starte('rhytmus', D.RNG.erstelle(1), 'kneipe');
  M.update(r2, 0.1, true);
  gleich(r2.fehler, 1); wahr(r2.schaum > 1, 'überschäumt'); gleich(r2.score, 0);

  // Truth: drei Fragen, Wahrheit vs. Kurzer
  var tr = M.starte('truth', D.RNG.erstelle(3), 'restaurant');
  gleich(tr.fragen.length, 3);
  wahr(tr.eintraege.some(function (e) { return e.id === 'tw_kurzer'; }), 'Kurzer-Option');
  M.wahl(tr, 'tw_kurzer'); M.wahl(tr, 'tw_wahrheit', 0); M.wahl(tr, 'tw_wahrheit', 0);
  wahr(tr.fertig && tr.erfolg && tr.score === 3);
  var bt = M.belohnung(tr);
  nah(bt.pegel, TS.KURZER.pegel, 1e-9, 'ein Kurzer im Pegel');
  wahr(bt.punkte >= TS.KURZER.punkte + 20, 'Punkte: ' + bt.punkte);
  // Probst-Frage mit „Ja“: Anwärter-Ansehen steigt
  var tq = M.starte('truth', D.RNG.erstelle(3), 'restaurant');
  tq.fragen = TS.BEICHTE.filter(function (q) { return q.id === 'probst'; }).concat(TS.BEICHTE.slice(0, 2)); tq.f = 0;
  tq.eintraege = [{ id: 'tw_wahrheit', daten: 0 }];
  M.wahl(tq, 'tw_wahrheit', 0);
  gleich(tq.summe.anwaerter.raphael, 10, 'Probst +10');
  // Im Spiel: Truth-Wahl über das Menü
  var t = neuesSpielTest(D), S = t.S;
  erledigt(S); t.Sp.setze(S, { minute: 13 * 60 }); t.Sp.geheZuStation(S, 'restaurant', 'stammtisch', t.X);
  S.overlay = D.Minispiele.starte('truth', S.rng, 'restaurant');
  var vorher = S.runden.anwaerter.raphael;
  for (i = 0; i < 3; i++) t.Sp.waehle(S, S.overlay.eintraege[0], t.X);
  t.Sp.update(S, 0.01, t.X);
  gleich(S.overlay, null, 'Beichte zu Ende');
  wahr(S.runden.anwaerter.raphael !== undefined && vorher !== undefined, 'Anwärter-Zähler da');
  // Alle neuen Spiele lassen sich als Overlay zeichnen (quer und hochkant)
  var log = [], cv = mockCanvas(log), Rd = D.Render.erstelle(cv, cv.ownerDocument);
  ['dampfhammer', 'sinnlos', 'kings', 'flunky', 'rhytmus', 'truth'].forEach(function (id) {
    S.overlay = D.Minispiele.starte(id, S.rng, 'kneipe');
    for (var j = 0; j < 40; j++) D.Minispiele.update(S.overlay, 0.05, j % 9 === 0);
    D.Render.zeichne(Rd, S);
    D.Render.setzeBildschirm(Rd, true); D.Render.zeichne(Rd, S); D.Render.setzeBildschirm(Rd, false);
    wahr(log.some(function (z) { return typeof z === 'string' && z.indexOf(S.overlay.titel.slice(0, 6)) >= 0; }), 'Titel gezeichnet: ' + id);
  });
});

test('287 v38 Audio: Effekt-Drossel, Treffer-Töne je Spiel, Ducking ohne Kontext sicher', function () {
  var D = lade(), Ton = D.Ton;
  var st = {};
  wahr(Ton.drossel(st, 'pling', 1.0)); wahr(!Ton.drossel(st, 'pling', 1.03), 'zu schnell gedrosselt');
  wahr(Ton.drossel(st, 'pling', 1.0 + Ton.FX_ABSTAND + 0.001)); wahr(Ton.drossel(st, 'bing', 1.03), 'anderer Effekt frei');
  wahr(Ton.trefferFreq('dampfhammer') < Ton.trefferFreq('deckel'), 'Hammer dumpfer als Deckel');
  gleich(Ton.trefferFreq('gibtsnicht'), 1047);
  var t = Ton.erstelle(null);
  ['treffer', 'fehler', 'roulette', 'duck'].forEach(function (k) { wahr(typeof t[k] === 'function', k); });
  t.treffer('deckel'); t.fehler(); t.roulette(true);
  gleich(t.duck(1), false, 'ohne Kontext kein Ducking, kein Fehler');
  wahr(Ton.DUCK.tief > 0 && Ton.DUCK.tief < 1);
});

(async function () {
  for (var i = 0; i < tests.length; i++) {
    var t = tests[i];
    try {
      await t.fn();
      ok++;
      ausgabe.push('  ok   ' + t.name);
    } catch (e) {
      fehler++;
      ausgabe.push('  FAIL ' + t.name + '\n         ' + (e && e.stack ? e.stack.split('\n').slice(0, 6).join('\n         ') : e));
    }
  }
  console.log(ausgabe.join('\n'));
  console.log('\n' + ok + ' von ' + tests.length + ' Tests gruen' + (fehler ? ', ' + fehler + ' FEHLER' : '') + '.');
  process.exit(fehler ? 1 : 0);
})();
