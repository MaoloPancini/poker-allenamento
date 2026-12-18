// Prove del motore web (stesse della versione Java). Si lancia con:
// /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc engine.js test/prova-motore.js
"use strict";
(() => {
  const P = Poker;
  const out = typeof print === "function" ? print : console.log;
  let errors = 0;
  const check = (ok, msg) => { if (!ok) { errors++; out("ERRORE: " + msg); } };
  const cards = s => s.split(" ").map(t => {
    const r = t.slice(0, -1), su = t.slice(-1);
    const rank = r === "A" ? 14 : r === "K" ? 13 : r === "Q" ? 12 : r === "J" ? 11 : parseInt(r, 10);
    return { rank, suit: "cqfp".indexOf(su) };
  });
  const tx = new P.Evaluator(2, false), it = new P.Evaluator(7, true);
  const cmp = P.compareValues;

  check(cmp(tx.best(cards("9c 9q 9f 4p 4c")), tx.best(cards("2c 7c 9c Jc Kc"))) > 0, "Texas: il full batte il colore");
  check(cmp(it.best(cards("7c 8c 10c Jc Kc")), it.best(cards("9c 9q 9f 7p 7c"))) > 0, "Italiano: il colore batte il full");
  check(tx.best(cards("Ac 2q 3f 4p 5c")).category === 4, "Texas: A-2-3-4-5 è scala");
  const minima = it.best(cards("Ac 7q 8f 9p 10c"));
  check(minima.category === 4 && minima.ranks[0] === 10, "Italiano: A-7-8-9-10 scala minima");
  check(cmp(it.best(cards("8c 9q 10f Jp Qc")), minima) > 0, "Italiano: 8-Q batte la scala minima");
  check(tx.best(cards("Ac Kc Qc Jc 10c")).category === 9, "Scala reale");
  check(it.canOpen(cards("Jc Jp 7c 8q 10f")), "Apre con coppia di J");
  check(!it.canOpen(cards("10c 10p 7c 8q Kf")), "Non apre con coppia di 10");
  check(it.canOpen(cards("8c 8p 7c 7q Kf")), "Apre con doppia coppia");
  check(cmp(it.best(cards("Jc Jq 7c 8q 10f")), it.best(cards("Jf Jp 7f 8p 10p"))) > 0, "Italiano: a parità vince il seme");
  check(P.valueName(tx.best(cards("Kc Kq Kf 7p 7c 2q 3f"))) === "Full di K e 7", "Nome full");
  check(P.discards(cards("Jc Jp 7c 8q 10f"), it).join() === "2,3,4", "Cambio con coppia");
  check(P.discards(cards("Ac Kc 9c 7c 8q"), it).join() === "4", "Cambio per il colore");
  check(P.discards(cards("Ac 7c 8f 9p 10c"), it).length === 0, "Servito con scala");
  check(P.eur(1000) === "1.000 €", "Euro: " + P.eur(1000));

  // Partite simulate: tutte le scelte prese dal computer, anche per "Tu".
  let hands = 0, showdowns = 0, noOpen = 0;
  const t0 = Date.now();
  for (let game = 0; game < 60; game++) {
    const v = game % 2 === 0 ? "HOLDEM" : "ITALIANO";
    const n = 2 + game % 5;
    const budget = [500, 1000, 2000, 5000][game % 4];
    let g = new P.Game(v, n, budget, game % 4 === 3 ? P.MISTI : game % 3);
    const total = budget * n;
    for (let h = 0; h < 80 && !(h > 0 && g.isGameOver()); h++) {
      g.startHand();
      hands++;
      let guard = 0;
      while (g.phase !== "HAND_OVER") {
        if (++guard > 500) { check(false, "mano bloccata"); break; }
        const p = g.current();
        if (!p) { check(false, "nessuno di turno in " + g.phase); break; }
        if (p.human) {
          if (g.phase === "DRAW") g.draw(P.discards(p.hand, g.eval));
          else {
            const r = Math.random();
            if (r < 0.15 && g.toCall(p) > 0) g.fold();
            else if (r < 0.8 || !g.canRaise(p)) g.checkOrCall();
            else g.raiseTo(g.minRaiseTo(p) + Math.floor(Math.random() * 3) * g.unit);
          }
        } else g.stepComputer();
        // Salva e riprendi a metà mano, come fa il telefono.
        if (guard % 7 === 0) g = P.Game.restore(JSON.parse(JSON.stringify(g)));
      }
      const r = g.result;
      if (r.noOpen) noOpen++; else if (r.showdown) showdowns++;
      const chips = g.players.reduce((s, p) => s + p.chips, 0) + g.carry;
      check(chips === total, "soldi non tornano: " + chips + " invece di " + total + " (" + v + ", " + n + " giocatori)");
      check(g.players.every(p => p.chips >= 0), "soldi negativi");
      if (!r.noOpen) check(r.winners.every(i => r.values[i] !== null), "punto del vincitore mancante");
    }
  }
  out("Mani giocate: " + hands + " (al confronto: " + showdowns + ", senza apertura: " + noOpen + ") in " + (Date.now() - t0) + " ms");
  out(errors === 0 ? "TUTTO OK" : errors + " ERRORI");
})();
