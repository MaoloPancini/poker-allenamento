// Motore del gioco: stesse regole e stesso computer della versione Android (cartella app/src/.../engine).
// Carte, punti e partita sono oggetti semplici, così la partita si salva sul telefono e si riprende.
"use strict";

const Poker = (() => {
  // ---------- carte ----------
  // Semi in ordine di valore italiano: cuori, quadri, fiori, picche.
  const SUIT_SYMBOLS = ["♥︎", "♦︎", "♣︎", "♠︎"];

  function rankLabel(r) {
    return r === 11 ? "J" : r === 12 ? "Q" : r === 13 ? "K" : r === 14 ? "A" : String(r);
  }
  function cardText(c) { return rankLabel(c.rank) + SUIT_SYMBOLS[c.suit]; }
  function cardsText(cs) { return cs.map(cardText).join(" "); }
  function sameCard(a, b) { return a.rank === b.rank && a.suit === b.suit; }
  function isRed(c) { return c.suit < 2; }

  function fullDeck(lowRank) {
    const all = [];
    for (let s = 0; s < 4; s++) for (let r = lowRank; r <= 14; r++) all.push({ rank: r, suit: s });
    return all;
  }
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function newDeck(lowRank) { return { cards: shuffle(fullDeck(lowRank)), discards: [] }; }
  /** Pesca una carta; se il mazzo è finito rimescola gli scarti (regola del poker italiano). */
  function deckDraw(d) {
    if (d.cards.length === 0) {
      if (d.discards.length === 0) throw new Error("Mazzo vuoto");
      d.cards = shuffle(d.discards);
      d.discards = [];
    }
    return d.cards.pop();
  }

  /** Cifra in euro, con il punto delle migliaia: "1.000 €" (spazio che non va a capo). */
  function eur(v) {
    const s = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return (v < 0 ? "-" : "") + s + " €";
  }

  // ---------- punti ----------
  const CARTA_ALTA = 0, COPPIA = 1, DOPPIA_COPPIA = 2, TRIS = 3, SCALA = 4,
    COLORE = 5, FULL = 6, POKER = 7, SCALA_COLORE = 8, SCALA_REALE = 9;

  /** Posizione del punto in classifica: nel poker italiano il colore batte il full. */
  function order(cat, italian) {
    if (!italian) return cat;
    if (cat === COLORE) return FULL;
    if (cat === FULL) return COLORE;
    return cat;
  }
  function makeValue(category, ranks, suitTie, italian) {
    let s = order(category, italian);
    for (let i = 0; i < 5; i++) s = s * 16 + (i < ranks.length ? ranks[i] : 0);
    return { category, ranks, suitTie, italian, score: s };
  }
  /** >0 se a batte b. A parità, nel poker italiano vince il seme (cuori il più forte). */
  function compareValues(a, b) {
    if (a.score !== b.score) return a.score > b.score ? 1 : -1;
    if (!a.italian) return 0;
    return b.suitTie - a.suitTie;
  }
  function categoryName(cat, italian) {
    switch (cat) {
      case CARTA_ALTA: return "Carta alta";
      case COPPIA: return "Coppia";
      case DOPPIA_COPPIA: return "Doppia coppia";
      case TRIS: return "Tris";
      case SCALA: return "Scala";
      case COLORE: return "Colore";
      case FULL: return "Full";
      case POKER: return "Poker";
      case SCALA_COLORE: return italian ? "Scala reale" : "Scala colore";
      default: return italian ? "Scala reale massima" : "Scala reale";
    }
  }
  /** Nome completo, per esempio "Coppia di J" o "Full di K e 7". */
  function valueName(v) {
    const r = v.ranks, r0 = r.length > 0 ? rankLabel(r[0]) : "", r1 = r.length > 1 ? rankLabel(r[1]) : "";
    switch (v.category) {
      case CARTA_ALTA: return "Carta alta " + r0;
      case COPPIA: return "Coppia di " + r0;
      case DOPPIA_COPPIA: return "Doppia coppia " + r0 + " e " + r1;
      case TRIS: return "Tris di " + r0;
      case SCALA: return "Scala al " + r0;
      case COLORE: return "Colore " + r0;
      case FULL: return "Full di " + r0 + " e " + r1;
      case POKER: return "Poker di " + r0;
      case SCALA_COLORE: return categoryName(v.category, v.italian) + " al " + r0;
      default: return categoryName(v.category, v.italian);
    }
  }
  /** Carte di spareggio (es. la quinta carta di una doppia coppia), "" se non ce ne sono. */
  function kickers(v) {
    let from;
    switch (v.category) {
      case CARTA_ALTA: case COPPIA: case TRIS: case POKER: from = 1; break;
      case DOPPIA_COPPIA: from = 2; break;
      default: return "";
    }
    return v.ranks.slice(from).map(rankLabel).join(" ");
  }

  /** Gruppi [valore, quante] ordinati per quantità e poi per valore. */
  function groups(count) {
    const g = [];
    for (let r = 14; r >= 2; r--) if (count[r] > 0) g.push([r, count[r]]);
    g.sort((x, y) => x[1] !== y[1] ? y[1] - x[1] : y[0] - x[0]);
    return g;
  }
  function bestSuitOf(cards, rank) {
    let s = 4;
    for (const c of cards) if (c.rank === rank && c.suit < s) s = c.suit;
    return s === 4 ? 3 : s;
  }

  /** Calcola i punti. lowRank è la carta più bassa del mazzo (2 nel Texas, 7 nel poker italiano in 4). */
  class Evaluator {
    constructor(lowRank, italian) { this.lowRank = lowRank; this.italian = italian; }

    /** Miglior punto con 1..7 carte (con meno di 5 contano solo coppie, tris e poker). */
    best(cards) {
      const n = cards.length;
      if (n < 5) return this.partial(cards);
      if (n === 5) return this.eval5(cards);
      let best = null;
      const five = new Array(5);
      for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let d = b + 1; d < n; d++)
        for (let e = d + 1; e < n; e++) for (let f = e + 1; f < n; f++) {
          five[0] = cards[a]; five[1] = cards[b]; five[2] = cards[d]; five[3] = cards[e]; five[4] = cards[f];
          const v = this.eval5(five);
          if (best === null || compareValues(v, best) > 0) best = v;
        }
      return best;
    }

    partial(cards) {
      const count = new Array(15).fill(0);
      for (const c of cards) count[c.rank]++;
      const g = groups(count);
      const ranks = g.map(x => x[0]);
      const top = g.length ? g[0][1] : 0, second = g.length > 1 ? g[1][1] : 0;
      let cat;
      if (top === 4) cat = POKER;
      else if (top === 3) cat = TRIS;
      else if (top === 2 && second === 2) cat = DOPPIA_COPPIA;
      else if (top === 2) cat = COPPIA;
      else cat = CARTA_ALTA;
      return makeValue(cat, ranks, bestSuitOf(cards, ranks.length ? ranks[0] : 0), this.italian);
    }

    eval5(cards) {
      const count = new Array(15).fill(0);
      let flush = true;
      const s0 = cards[0].suit;
      for (const c of cards) { count[c.rank]++; if (c.suit !== s0) flush = false; }
      const g = groups(count);
      const low = this.lowRank;
      let straightHigh = 0;
      if (g.length === 5) {
        const hi = g[0][0], lo = g[4][0];
        if (hi - lo === 4) straightHigh = hi;
        // Scala con l'asso basso: A-2-3-4-5 nel Texas, A-7-8-9-10 nel poker italiano a 32 carte.
        else if (hi === 14 && count[low] === 1 && count[low + 1] === 1 && count[low + 2] === 1 && count[low + 3] === 1)
          straightHigh = low + 3;
      }
      let cat, ranks;
      if (straightHigh > 0 && flush) {
        cat = straightHigh === 14 ? SCALA_REALE : SCALA_COLORE;
        ranks = [straightHigh];
      } else if (g[0][1] === 4) {
        cat = POKER; ranks = [g[0][0], g[1][0]];
      } else if (g[0][1] === 3 && g[1][1] === 2) {
        cat = FULL; ranks = [g[0][0], g[1][0]];
      } else if (flush) {
        cat = COLORE; ranks = g.map(x => x[0]);
      } else if (straightHigh > 0) {
        cat = SCALA; ranks = [straightHigh];
      } else {
        ranks = g.map(x => x[0]);
        if (g[0][1] === 3) cat = TRIS;
        else if (g[0][1] === 2 && g[1][1] === 2) cat = DOPPIA_COPPIA;
        else if (g[0][1] === 2) cat = COPPIA;
        else cat = CARTA_ALTA;
      }
      const suitTie = flush ? s0 : bestSuitOf(cards, ranks[0]);
      return makeValue(cat, ranks, suitTie, this.italian);
    }

    /** Apertura nel poker italiano: coppia di J o meglio. */
    canOpen(hand) {
      const v = this.best(hand);
      if (v.category >= DOPPIA_COPPIA) return true;
      return v.category === COPPIA && v.ranks[0] >= 11;
    }
  }

  // ---------- cambio da manuale (poker italiano) ----------
  const NO_DRAW = 0, FLUSH_DRAW = 1, STRAIGHT_DRAW = 2;

  /** Posizioni delle carte da cambiare, in ordine crescente. */
  function discards(hand, ev) {
    const out = [];
    const v = ev.best(hand);
    switch (v.category) {
      case TRIS: case DOPPIA_COPPIA: case COPPIA: {
        // Si tengono le carte che fanno il punto, si cambiano le altre.
        const count = new Array(15).fill(0);
        for (const c of hand) count[c.rank]++;
        for (let i = 0; i < hand.length; i++) if (count[hand[i].rank] < 2) out.push(i);
        return out;
      }
      case CARTA_ALTA: {
        const odd = drawKind(hand, ev)[1];
        if (odd >= 0) return [odd];
        let hi = 0;
        for (let i = 1; i < hand.length; i++) if (hand[i].rank > hand[hi].rank) hi = i;
        for (let i = 0; i < hand.length; i++) if (i !== hi) out.push(i);
        return out;
      }
      default: return out; // scala, colore, full, poker: servito
    }
  }
  function drawKind(hand, ev) {
    const suits = [0, 0, 0, 0];
    for (const c of hand) suits[c.suit]++;
    for (let s = 0; s < 4; s++) if (suits[s] === 4)
      for (let i = 0; i < hand.length; i++) if (hand[i].suit !== s) return [FLUSH_DRAW, i];
    for (let skip = 0; skip < hand.length; skip++) {
      const r = [];
      for (let i = 0; i < hand.length; i++) if (i !== skip) r.push(hand[i].rank);
      r.sort((a, b) => a - b);
      let distinct = true;
      for (let i = 1; i < r.length; i++) if (r[i] === r[i - 1]) distinct = false;
      if (!distinct) continue;
      if (r[3] - r[0] === 3) return [STRAIGHT_DRAW, skip];
      // Asso più le tre carte più basse del mazzo: scala minima.
      if (r[3] === 14 && r[0] === ev.lowRank && r[2] === ev.lowRank + 2) return [STRAIGHT_DRAW, skip];
    }
    return [NO_DRAW, -1];
  }
  /** Spiegazione del cambio consigliato, quando il giocatore ha fatto diversamente. */
  function explainDraw(hand, ev, keep, changed) {
    const v = ev.best(hand);
    const tieni = keep.length ? " (tieni " + cardsText(keep) + ")" : "";
    let reason;
    switch (v.category) {
      case COPPIA: reason = "Con " + valueName(v) + " di solito si tiene la coppia e si cambiano le altre 3 carte" + tieni + "."; break;
      case DOPPIA_COPPIA: reason = "Con " + valueName(v) + " si cambia solo la quinta carta" + tieni + ": puoi fare full."; break;
      case TRIS: reason = "Con " + valueName(v) + " si tengono le tre carte e se ne cambiano 2" + tieni + "."; break;
      case CARTA_ALTA: {
        const kind = drawKind(hand, ev)[0];
        if (kind === FLUSH_DRAW) reason = "Avevi 4 carte dello stesso seme: conviene cambiare solo quella diversa e cercare il colore" + tieni + ".";
        else if (kind === STRAIGHT_DRAW) reason = "Avevi 4 carte in fila: conviene cambiare solo quella fuori scala" + tieni + ".";
        else reason = "Senza punto conviene tenere la carta più alta e cambiarne 4" + tieni + ".";
        break;
      }
      default: reason = "Avevi già " + valueName(v) + ": conveniva essere serviti, senza cambiare.";
    }
    return "Al cambio ne hai cambiate " + changed + ". " + reason;
  }

  // ---------- probabilità di vincere ----------
  /** Stima simulando molte mani, con carte a caso per gli avversari. */
  function estimate(g, p, iterations) {
    const opponents = g.inHandCount() - 1;
    if (opponents <= 0) return 1;
    const ev = g.eval;
    const pool = fullDeck(g.lowRank).filter(c => !p.hand.some(h => sameCard(h, c)) && !g.board.some(b => sameCard(b, c)));
    const beforeDraw = g.italian && g.street === 0;
    let total = 0;
    for (let it = 0; it < iterations; it++) {
      shuffle(pool);
      let next = 0, my, best = null, ties = 0;
      if (!g.italian) {
        const board = g.board.slice();
        while (board.length < 5) board.push(pool[next++]);
        my = ev.best(p.hand.concat(board));
        for (let o = 0; o < opponents; o++) {
          const v = ev.best([pool[next++], pool[next++]].concat(board));
          const c = best === null ? 1 : compareValues(v, best);
          if (c > 0) { best = v; ties = 0; } else if (c === 0) ties++;
        }
      } else {
        // Prima si danno le carte a tutti, poi si cambia con quelle che restano.
        next = 5 * opponents;
        const mine = p.hand.slice();
        if (beforeDraw && p.discarded < 0) next = redraw(mine, ev, pool, next);
        my = ev.best(mine);
        for (let o = 0; o < opponents; o++) {
          const other = pool.slice(o * 5, o * 5 + 5);
          if (beforeDraw) next = redraw(other, ev, pool, next);
          const v = ev.best(other);
          const c = best === null ? 1 : compareValues(v, best);
          if (c > 0) { best = v; ties = 0; } else if (c === 0) ties++;
        }
      }
      const c = compareValues(my, best);
      if (c > 0) total += 1;
      else if (c === 0) total += 1 / (ties + 2);
    }
    return total / iterations;
  }
  function redraw(hand, ev, pool, next) {
    for (const pos of discards(hand, ev)) {
      if (next >= pool.length) break;
      hand[pos] = pool[next++];
    }
    return next;
  }

  // ---------- commenti a fine mano ----------
  const OK = "✓ ", WARN = "⚠ ", UP = "↑ ", INFO = "• ";
  const pct = v => Math.round(v * 100) + "%";
  /** Una probabilità detta a parole: "circa 1 volta su 4", "circa 7 volte su 10". */
  function often(p) {
    if (p >= 0.95) return "quasi sempre";
    if (p < 0.03) return "quasi mai";
    if (p >= 0.45) {
      const n = Math.round(p * 10);
      return n === 5 ? "circa 1 volta su 2" : "circa " + n + " volte su 10";
    }
    return "circa 1 volta su " + Math.round(1 / p);
  }
  const potOdds = d => d.toCall <= 0 ? 0 : d.toCall / (d.pot + d.toCall);
  const capital = s => s ? s[0].toUpperCase() + s.slice(1) : s;
  function chance(d) { return "Le tue probabilità di vincere: " + pct(d.equity) + ", cioè " + often(d.equity) + "."; }
  function price(d) {
    const odds = potOdds(d);
    return "Pagavi " + eur(d.toCall) + " per giocarti un piatto di " + eur(d.pot + d.toCall)
      + ": per andare in pari bastava vincere " + often(odds) + " (" + pct(odds) + ").";
  }
  function average(d) {
    const fair = 1 / (d.opponents + 1);
    return d.opponents === 1
      ? "Contro un avversario, una mano normale vince 1 volta su 2 (50%)."
      : "Con " + d.opponents + " avversari, una mano normale vince " + often(fair) + " (" + pct(fair) + ").";
  }
  function comment(d) {
    const w = capital(d.where);
    const fair = 1 / (d.opponents + 1);
    const strong = Math.max(0.6, fair + 0.3);
    const odds = potOdds(d);
    switch (d.kind) {
      case "FOLD":
        if (d.equity > odds + 0.10)
          return WARN + w + " hai lasciato, ma conveniva vedere.\n" + chance(d) + "\n" + price(d)
            + "\nLe tue probabilità erano più alte di quelle che servivano: vedendo, alla lunga ci guadagnavi.";
        return OK + w + " hai fatto bene a lasciare.\n" + chance(d) + "\n" + price(d) + "\nLe probabilità erano troppo basse per quel prezzo.";
      case "CALL":
        if (d.equity < odds - 0.08)
          return WARN + w + " hai visto " + eur(d.toCall) + ", ma era troppo caro.\n" + chance(d) + "\n" + price(d)
            + "\nServiva " + pct(odds) + " e avevi " + pct(d.equity) + ": giocando sempre così, alla lunga si perde.";
        if (d.equity > strong)
          return UP + w + " hai visto con una mano forte: potevi rilanciare.\n" + chance(d) + "\n" + price(d)
            + "\nAvevi molto più del necessario: rilanciando facevi pagare di più chi restava.";
        if (d.equity < odds)
          return INFO + w + " hai visto " + eur(d.toCall) + " al limite.\n" + chance(d) + "\n" + price(d) + "\nEri quasi in pari: scelta accettabile.";
        return OK + w + " vedere " + eur(d.toCall) + " era giusto.\n" + chance(d) + "\n" + price(d) + "\nAvevi più probabilità di quelle che servivano.";
      case "CHECK":
        if (d.equity > strong)
          return UP + w + " hai visto senza puntare, ma potevi puntare.\n" + chance(d) + "\n" + average(d)
            + "\nEri ben sopra la media: puntando, gli altri avrebbero dovuto pagare per restare.";
        return OK + w + " hai visto senza puntare.\n" + chance(d);
      case "BET": case "RAISE": case "OPEN": {
        const verb = d.kind === "OPEN" ? "aperto" : d.kind === "BET" ? "puntato" : "rilanciato";
        const what = " hai " + verb + " " + eur(d.amount);
        if (d.equity < fair * 0.8)
          return INFO + w + what + " con una mano debole: era un bluff.\n" + chance(d) + "\n" + average(d)
            + "\nUn bluff funziona solo se gli altri lasciano: ogni tanto va bene, meglio contro uno o due avversari.";
        if (d.equity >= fair + 0.15)
          return OK + w + what + ": giusto.\n" + chance(d) + "\n" + average(d) + "\nEri sopra la media: è giusto far pagare gli altri.";
        return INFO + w + what + " con una mano nella media.\n" + chance(d) + "\n" + average(d) + "\nNon eri favorito: attento a quanto rischi.";
      }
      case "DRAW":
        return d.drawNote == null ? OK + "Al cambio hai scelto come da manuale." : WARN + d.drawNote;
    }
    return null;
  }
  function advise(g, r) {
    for (const d of g.decisions) {
      const line = comment(d);
      if (line) r.advice.push(line);
    }
    if (r.advice.length && !r.advice.some(s => s.startsWith(WARN) || s.startsWith(UP)))
      r.advice.unshift("Hai giocato bene questa mano.");
  }

  // ---------- computer ----------
  function aiDecide(g, p) {
    const opponents = g.inHandCount() - 1;
    const toCall = g.toCall(p);
    const pot = g.pot();
    // Il livello cambia quanto bene il computer valuta la sua mano e quanto rispetta le puntate altrui.
    const lv = Math.max(0, Math.min(2, p.level));
    const iterations = [80, 250, 450][lv];
    const noise = [0.15, 0.05, 0][lv];
    const respect = [0.05, 0.3, 0.4][lv];
    let eq = estimate(g, p, iterations);
    eq = Math.max(0, Math.min(1, eq + gaussian() * noise));
    // Chi punta forte di solito ha una mano migliore di una a caso.
    const pressure = toCall === 0 ? 0 : Math.min(1, toCall / Math.max(1, pot - toCall));
    const adj = eq * (1 - respect * pressure);
    const fair = 1 / (opponents + 1);
    const canRaise = g.canRaise(p);
    // Il principiante vede troppo spesso, l'esperto è più selettivo.
    const margin = p.margin + [-0.08, 0, 0.02][lv];

    if (toCall === 0) {
      if (!canRaise) return { type: "CALL" };
      let value = adj > fair + 0.15 + margin - p.aggression * 0.1;
      if (g.openingRound()) value = Math.random() < 0.9; // ha coppia di J o meglio: di solito apre
      const bluff = !value && (lv === 0 || opponents <= (lv === 2 ? 1 : 2)) && Math.random() < p.bluff;
      if (value || bluff) return { type: "RAISE", to: aiSize(g, p, pot, adj, bluff) };
      return { type: "CALL" };
    }
    const odds = toCall / (pot + toCall);
    if (adj > odds + margin) {
      const strong = adj > fair + 0.25 && adj > 0.45;
      if (canRaise && strong && Math.random() < 0.35 + p.aggression * 0.4)
        return { type: "RAISE", to: aiSize(g, p, pot, adj, false) };
      return { type: "CALL" };
    }
    if (canRaise && opponents <= 2 && toCall < pot / 3 && Math.random() < p.bluff * 0.5)
      return { type: "RAISE", to: aiSize(g, p, pot, adj, true) };
    return { type: "FOLD" };
  }
  function aiSize(g, p, pot, eq, bluff) {
    const r = Math.random();
    const frac = p.level === 0 ? 0.3 + r * 0.9 // puntate a caso
      : p.level === 2 ? 0.6 + r * 0.15 + (bluff ? 0 : Math.max(0, eq - 0.7))
        : 0.45 + r * 0.35 + (bluff ? 0 : Math.max(0, eq - 0.6));
    const step = Math.max(1, g.smallBlind);
    const extra = Math.round(pot * frac / step) * step;
    let to = g.currentBet === 0 ? Math.max(g.unit, extra) : g.currentBet + Math.max(g.minRaise, extra);
    const max = g.maxRaiseTo(p);
    if (to > max * 0.85) to = max; // tanto vale andare all-in
    return Math.max(g.minRaiseTo(p), Math.min(to, max));
  }
  function gaussian() {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  // ---------- partita ----------
  // A ogni partita si pescano nomi diversi da questo elenco.
  const NAMES = ["Marco", "Giulia", "Luca", "Sara", "Franco", "Elena", "Davide", "Chiara", "Matteo", "Laura",
    "Andrea", "Francesca", "Roberto", "Silvia", "Giorgio", "Anna", "Stefano", "Marta", "Alberto", "Valentina",
    "Enrico", "Federica", "Simone", "Beatrice", "Riccardo", "Irene", "Nicola", "Paola"];
  // margine, aggressività, bluff: prudente, equilibrato, aggressivo, imprevedibile
  const STYLES = [[0.08, 0.25, 0.02], [0.03, 0.5, 0.05], [-0.03, 0.8, 0.10], [0.0, 0.6, 0.18]];
  const LEVELS = ["Principiante", "Medio", "Esperto"];
  const MISTI = -1;

  function newPlayer(name, human, chips, style) {
    return {
      name, human, chips, margin: style[0], aggression: style[1], bluff: style[2], level: 1,
      hand: [], folded: false, allIn: false, out: false, acted: false,
      bet: 0, totalBet: 0, lastAction: "", discarded: -1,
    };
  }
  const inHand = p => !p.out && !p.folded;
  const canAct = p => inHand(p) && !p.allIn;

  class Game {
    /** variant: "HOLDEM" o "ITALIANO"; level: MISTI oppure 0..2 uguale per tutti. */
    constructor(variant, numPlayers, budget, level) {
      if (variant === undefined) return; // usato per riprendere una partita salvata
      this.variant = variant;
      this.italian = variant === "ITALIANO";
      this.numPlayers = numPlayers;
      this.startingChips = budget;
      // Poker italiano: in 4 si gioca dal 7 all'asso, una carta in meno per ogni giocatore in meno.
      this.lowRank = this.italian ? 11 - numPlayers : 2;
      this.unit = Math.max(2, Math.floor(budget / 100 / 2) * 2);
      this.smallBlind = this.unit / 2;
      this.players = [newPlayer("Tu", true, budget, [0, 0, 0])];
      const styles = shuffle(STYLES.slice());
      const names = shuffle(NAMES.slice());
      const levels = [];
      while (levels.length < numPlayers - 1) levels.push(...shuffle([0, 1, 2]));
      for (let i = 1; i < numPlayers; i++) {
        const p = newPlayer(names[i - 1], false, budget, styles[(i - 1) % styles.length]);
        p.level = level === MISTI ? levels[i - 1] : level;
        this.players.push(p);
      }
      this.phase = "HAND_OVER";
      this.handNumber = 0;
      this.dealer = -1;
      this.toAct = -1;
      this.street = 0;
      this.currentBet = 0;
      this.minRaise = 0;
      this.opener = -1;
      this.carry = 0;
      this.board = [];
      this.log = [];
      this.decisions = [];
      this.result = null;
      this.deck = null;
      this.chipsAtStart = [];
    }

    get eval() {
      if (!this._eval) Object.defineProperty(this, "_eval", { value: new Evaluator(this.lowRank, this.italian), enumerable: false });
      return this._eval;
    }
    get human() { return this.players[0]; }
    static restore(data) { return Object.assign(new Game(), data); }

    // ---------- informazioni per lo schermo ----------
    deckSize() { return (15 - this.lowRank) * 4; }
    pot() { return this.carry + this.players.reduce((s, p) => s + p.totalBet, 0); }
    current() { return this.toAct >= 0 ? this.players[this.toAct] : null; }
    waitingForHuman() {
      return (this.phase === "BETTING" || this.phase === "DRAW") && this.toAct >= 0 && this.players[this.toAct].human;
    }
    isGameOver() {
      if (this.phase !== "HAND_OVER") return false;
      if (this.human.chips === 0) return true;
      return !this.players.some(p => !p.human && p.chips > 0);
    }
    humanWonTable() { return this.isGameOver() && this.human.chips > 0; }
    toCall(p) { return Math.max(0, Math.min(this.currentBet - p.bet, p.chips)); }
    /** Italiano, primo giro: nessuno ha ancora aperto, si può solo passare o aprire. */
    openingRound() { return this.italian && this.street === 0 && this.currentBet === 0; }
    canRaise(p) {
      if (p.chips <= this.toCall(p)) return false;
      return !this.openingRound() || this.eval.canOpen(p.hand);
    }
    minRaiseTo(p) {
      const to = this.currentBet === 0 ? this.unit : this.currentBet + this.minRaise;
      return Math.min(to, this.maxRaiseTo(p));
    }
    maxRaiseTo(p) { return p.bet + p.chips; }
    inHandCount() { return this.players.filter(inHand).length; }
    index(p) { return this.players.indexOf(p); }
    streetName() {
      if (this.italian) return this.street === 0 ? "prima del cambio" : "dopo il cambio";
      return ["prima del flop", "al flop", "al turn", "al river"][this.street];
    }
    /** Il punto attuale di un giocatore (con le carte comuni nel Texas). */
    currentValue(p) {
      if (!p.hand.length) return null;
      return this.eval.best(this.italian ? p.hand : p.hand.concat(this.board));
    }

    // ---------- svolgimento della mano ----------
    startHand() {
      if (this.handNumber > 0 && this.isGameOver()) return;
      this.result = null;
      this.decisions = [];
      this.board = [];
      this.log = [];
      for (const p of this.players) {
        p.hand = []; p.folded = false; p.allIn = false; p.acted = false;
        p.bet = 0; p.totalBet = 0; p.lastAction = ""; p.discarded = -1;
        if (p.chips === 0) p.out = true;
        if (p.out) p.folded = true;
      }
      this.chipsAtStart = this.players.map(p => p.chips);
      this.handNumber++;
      this.dealer = this.nextSeat(this.dealer);
      this.deck = newDeck(this.lowRank);
      this.opener = -1;
      this.street = 0;
      const n = this.players.length;
      if (!this.italian) {
        const headsUp = this.inHandCount() === 2;
        const sb = headsUp ? this.dealer : this.nextSeat(this.dealer);
        const bb = this.nextSeat(sb);
        const psb = this.players[sb], pbb = this.players[bb];
        this.put(psb, this.smallBlind);
        psb.lastAction = "Buio piccolo " + eur(psb.bet);
        this.put(pbb, this.unit);
        pbb.lastAction = "Buio grande " + eur(pbb.bet);
        for (let r = 0; r < 2; r++) for (let i = 1; i <= n; i++) {
          const p = this.players[(this.dealer + i) % n];
          if (!p.out) p.hand.push(deckDraw(this.deck));
        }
        this.currentBet = Math.max(psb.bet, pbb.bet);
        this.minRaise = this.unit;
        this.phase = "BETTING";
        this.log.push("Mano " + this.handNumber + ": buio piccolo " + eur(this.smallBlind) + ", buio grande " + eur(this.unit) + ".");
        this.toAct = this.findNext(bb + 1);
        if (this.roundDone()) this.endRound();
      } else {
        for (const p of this.players) if (!p.out) {
          this.put(p, this.unit);
          p.bet = 0;
          p.lastAction = "Invito " + eur(p.totalBet);
        }
        for (let r = 0; r < 5; r++) for (let i = 1; i <= n; i++) {
          const p = this.players[(this.dealer + i) % n];
          if (!p.out) p.hand.push(deckDraw(this.deck));
        }
        for (const p of this.players) p.hand.sort((a, b) => a.rank !== b.rank ? b.rank - a.rank : a.suit - b.suit);
        this.log.push("Mano " + this.handNumber + ": invito " + eur(this.unit) + " a testa"
          + (this.carry > 0 ? ", nel piatto restano " + eur(this.carry) + " dalla mano prima." : "."));
        this.beginBetting(this.dealer + 1);
      }
    }

    nextSeat(from) {
      const n = this.players.length;
      for (let i = 1; i <= n; i++) {
        const idx = ((from + i) % n + n) % n;
        if (!this.players[idx].out) return idx;
      }
      return 0;
    }
    put(p, amount) {
      amount = Math.min(amount, p.chips);
      p.chips -= amount; p.bet += amount; p.totalBet += amount;
      if (p.chips === 0) p.allIn = true;
    }
    beginBetting(from) {
      this.currentBet = 0;
      this.minRaise = this.unit;
      for (const p of this.players) {
        p.bet = 0; p.acted = false;
        if (canAct(p) && this.street > 0) p.lastAction = "";
      }
      this.phase = "BETTING";
      this.toAct = this.findNext(from);
      if (this.roundDone()) this.endRound();
    }
    needsToAct(p) { return canAct(p) && (!p.acted || p.bet < this.currentBet); }
    findNext(start) {
      const n = this.players.length;
      for (let i = 0; i < n; i++) {
        const idx = ((start + i) % n + n) % n;
        if (this.needsToAct(this.players[idx])) return idx;
      }
      return -1;
    }
    roundDone() {
      if (this.inHandCount() <= 1) return true;
      const actors = this.players.filter(canAct);
      if (actors.length === 0) return true;
      // Tutti gli altri sono all-in: l'ultimo non deve scegliere se ha già messo quanto serve.
      if (actors.length === 1 && actors[0].bet >= this.currentBet) return true;
      return !this.players.some(p => this.needsToAct(p));
    }

    // ---------- azioni ----------
    fold() {
      const p = this.current();
      this.record(p, "FOLD", 0);
      p.folded = true; p.acted = true; p.lastAction = "Lascia";
      this.log.push(p.name + (p.human ? " lasci." : " lascia."));
      this.afterAction();
    }
    /** Vede senza puntare se non c'è nulla da pagare, altrimenti vede. */
    checkOrCall() {
      const p = this.current();
      const call = this.toCall(p);
      this.record(p, call === 0 ? "CHECK" : "CALL", call);
      p.acted = true;
      if (call === 0) {
        p.lastAction = "Vede gratis";
        this.log.push(p.name + (p.human ? " vedi senza puntare." : " vede senza puntare."));
      } else {
        this.put(p, call);
        p.lastAction = p.allIn ? "All-in " + eur(p.bet) : "Vede " + eur(p.bet);
        this.log.push(p.name + (p.allIn ? (p.human ? " vai all-in e vedi (" : " va all-in e vede (") + eur(p.bet) + ")."
          : (p.human ? " vedi " : " vede ") + eur(call) + "."));
      }
      this.afterAction();
    }
    /** Punta, apre o rilancia fino a un totale di "to" in questo giro. */
    raiseTo(to) {
      const p = this.current();
      if (!this.canRaise(p)) return this.checkOrCall();
      to = Math.min(Math.max(to, this.minRaiseTo(p)), this.maxRaiseTo(p));
      if (to <= this.currentBet) return this.checkOrCall();
      const opening = this.openingRound();
      this.record(p, opening ? "OPEN" : this.currentBet === 0 ? "BET" : "RAISE", to - p.bet);
      const before = this.currentBet;
      this.put(p, to - p.bet);
      if (to - before >= this.minRaise) this.minRaise = to - before;
      this.currentBet = to;
      p.acted = true;
      for (const o of this.players) if (o !== p && canAct(o)) o.acted = false;
      let what;
      if (opening) { this.opener = this.index(p); what = "Apre " + eur(to); }
      else if (before === 0) what = "Punta " + eur(to);
      else what = "Rilancia a " + eur(to);
      if (p.allIn) what = "All-in " + eur(to);
      p.lastAction = what;
      this.log.push(p.name + ": " + (p.human ? youForm(what) : what.toLowerCase()) + ".");
      this.afterAction();
    }
    afterAction() {
      if (this.inHandCount() === 1) return this.finishUncontested();
      if (this.roundDone()) this.endRound();
      else this.toAct = this.findNext(this.toAct + 1);
    }
    endRound() {
      for (const p of this.players) p.bet = 0;
      this.currentBet = 0;
      if (this.inHandCount() === 1) return this.finishUncontested();
      if (!this.italian) {
        if (this.street === 3) return this.showdown();
        this.street++;
        const cards = this.street === 1 ? 3 : 1;
        for (let i = 0; i < cards; i++) this.board.push(deckDraw(this.deck));
        this.log.push((this.street === 1 ? "Flop" : this.street === 2 ? "Turn" : "River") + ": " + cardsText(this.board) + ".");
        this.beginBetting(this.dealer + 1);
      } else if (this.street === 0) {
        if (this.opener < 0) return this.noOpen();
        this.phase = "DRAW";
        this.toAct = this.nextDrawer(this.dealer + 1);
      } else this.showdown();
    }
    noOpen() {
      this.carry = this.pot();
      for (const p of this.players) p.totalBet = 0;
      this.phase = "HAND_OVER";
      this.toAct = -1;
      const r = newResult(this.players.length);
      r.noOpen = true;
      this.players.forEach((p, i) => { r.net[i] = p.chips - this.chipsAtStart[i]; });
      r.lines.push("Nessuno ha la coppia di J o meglio per aprire.");
      r.lines.push("Si rimescola: il piatto di " + eur(this.carry) + " resta in palio per la prossima mano.");
      this.log.push("Nessuno apre, il piatto resta.");
      this.result = r;
      advise(this, r);
    }

    // ---------- cambio (poker italiano) ----------
    nextDrawer(start) {
      const n = this.players.length;
      for (let i = 0; i < n; i++) {
        const idx = ((start + i) % n + n) % n;
        const p = this.players[idx];
        if (inHand(p) && p.discarded < 0) return idx;
      }
      return -1;
    }
    /** Cambia le carte nelle posizioni indicate (al massimo 4). */
    draw(positions) {
      const p = this.current();
      if (this.phase !== "DRAW") return;
      const pos = positions.slice().sort((a, b) => b - a).slice(0, 4);
      if (p.human) this.recordDraw(p, pos);
      // Le carte nuove prendono il posto di quelle cambiate.
      for (const i of pos) {
        const old = p.hand[i];
        p.hand[i] = deckDraw(this.deck);
        this.deck.discards.push(old);
      }
      p.discarded = pos.length;
      p.lastAction = pos.length ? "Cambia " + pos.length : "Servito";
      this.log.push(p.name + (pos.length === 0 ? (p.human ? " sei servito." : " è servito.")
        : (p.human ? " cambi " : " cambia ") + pos.length + (pos.length === 1 ? " carta." : " carte.")));
      const next = this.nextDrawer(this.toAct + 1);
      if (next >= 0) this.toAct = next;
      else { this.street = 1; this.beginBetting(this.opener); }
    }

    // ---------- fine mano ----------
    finishUncontested() {
      const w = this.players.find(inHand);
      const amount = this.pot();
      const r = newResult(this.players.length);
      const wi = this.index(w);
      r.won[wi] = amount;
      r.winners.push(wi);
      w.chips += amount;
      // Anche se gli altri hanno lasciato, si mostra il punto di chi vince.
      r.values[wi] = this.currentValue(w);
      const withV = r.values[wi] ? " con " + valueName(r.values[wi]) : "";
      r.lines.push((w.human ? "Vinci" : w.name + " vince") + " il piatto di " + eur(amount) + withV + ": gli altri hanno lasciato.");
      this.close(r);
    }
    showdown() {
      const r = newResult(this.players.length);
      r.showdown = true;
      const n = this.players.length;
      this.players.forEach((p, i) => { if (inHand(p)) r.values[i] = this.currentValue(p); });
      const levels = [...new Set(this.players.filter(inHand).map(p => p.totalBet))].sort((a, b) => a - b);
      let prev = 0;
      levels.forEach((level, k) => {
        let amount = 0;
        for (const p of this.players) amount += Math.min(p.totalBet, level) - Math.min(p.totalBet, prev);
        if (k === 0) amount += this.carry;
        if (k === levels.length - 1) for (const p of this.players) amount += Math.max(0, p.totalBet - level);
        let best = [];
        for (let i = 1; i <= n; i++) {
          const idx = (this.dealer + i) % n;
          const p = this.players[idx];
          if (!inHand(p) || p.totalBet < level) continue;
          if (!best.length) best.push(idx);
          else {
            const c = compareValues(r.values[idx], r.values[best[0]]);
            if (c > 0) best = [idx]; else if (c === 0) best.push(idx);
          }
        }
        const share = Math.floor(amount / best.length);
        const rest = amount - share * best.length;
        best.forEach((idx, j) => {
          const got = share + (j < rest ? 1 : 0);
          r.won[idx] += got;
          this.players[idx].chips += got;
          if (!r.winners.includes(idx)) r.winners.push(idx);
        });
        if (amount > 0) {
          const you = best.includes(0);
          const ord = you ? [0, ...best.filter(i => i !== 0)] : best;
          const potName = levels.length > 1 ? (k === 0 ? "il piatto principale" : "un piatto laterale") : "il piatto";
          const verb = best.length > 1 ? (you ? " vi dividete " : " si dividono ") : you ? " vinci " : " vince ";
          r.lines.push(this.names(ord) + verb + potName + " di " + eur(amount) + " con " + valueName(r.values[best[0]]) + ".");
        }
        prev = level;
      });
      this.close(r);
    }
    names(idx) {
      return idx.map((i, k) => (k === 0 ? "" : k === idx.length - 1 ? " e " : ", ") + this.players[i].name).join("");
    }
    close(r) {
      for (const p of this.players) p.bet = 0; // le puntate sono già nel piatto
      this.carry = 0;
      this.phase = "HAND_OVER";
      this.toAct = -1;
      this.players.forEach((p, i) => { r.net[i] = p.chips - this.chipsAtStart[i]; });
      for (const p of this.players) if (!p.out && p.chips === 0)
        this.log.push(p.name + (p.human ? " hai finito i soldi." : " ha finito i soldi ed esce dal tavolo."));
      this.result = r;
      advise(this, r);
    }

    // ---------- computer ----------
    /** Fa giocare il computer di turno (una scelta o un cambio). */
    stepComputer() {
      const p = this.current();
      if (!p || p.human) return;
      if (this.phase === "DRAW") {
        const d = discards(p.hand, this.eval);
        if (p.level === 0 && d.length >= 2 && Math.random() < 0.4) {
          // Il principiante spesso si tiene una carta alta "di scorta": errore tipico.
          let hi = d[0];
          for (const i of d) if (p.hand[i].rank > p.hand[hi].rank) hi = i;
          d.splice(d.indexOf(hi), 1);
        }
        return this.draw(d);
      }
      if (this.phase !== "BETTING") return;
      const m = aiDecide(this, p);
      if (m.type === "FOLD") this.fold();
      else if (m.type === "CALL") this.checkOrCall();
      else this.raiseTo(m.to);
    }

    // ---------- registro delle tue scelte ----------
    record(p, kind, amount) {
      if (!p.human) return;
      const eq = estimate(this, p, 500);
      this.decisions.push({ kind, where: this.streetName(), equity: eq, toCall: this.toCall(p), pot: this.pot(),
        opponents: this.inHandCount() - 1, amount, drawNote: null });
    }
    recordDraw(p, pos) {
      const suggested = discards(p.hand, this.eval);
      const d = { kind: "DRAW", where: this.streetName(), equity: 0, toCall: 0, pot: this.pot(),
        opponents: this.inHandCount() - 1, amount: 0, drawNote: null };
      const mine = pos.slice().sort((a, b) => a - b);
      if (mine.join(",") !== suggested.join(",")) {
        const keep = p.hand.filter((c, i) => !suggested.includes(i));
        d.drawNote = explainDraw(p.hand, this.eval, keep, mine.length);
      }
      this.decisions.push(d);
    }
  }

  function youForm(what) {
    const w = what.toLowerCase();
    if (w.startsWith("apre")) return "apri" + w.slice(4);
    if (w.startsWith("punta")) return "punti" + w.slice(5);
    if (w.startsWith("rilancia")) return "rilanci" + w.slice(8);
    return w;
  }
  function newResult(n) {
    return { noOpen: false, showdown: false, won: new Array(n).fill(0), net: new Array(n).fill(0),
      values: new Array(n).fill(null), lines: [], advice: [], winners: [] };
  }

  return { Game, Evaluator, MISTI, LEVELS, eur, rankLabel, cardText, cardsText, isRed, valueName, kickers,
    compareValues, discards, inHand, canAct };
})();

if (typeof module !== "undefined") module.exports = Poker;
