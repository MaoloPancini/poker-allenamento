// Schermate dell'app web: menu, tavolo, comandi e finestre. Stesso comportamento dell'app Android.
"use strict";

(() => {
  const P = Poker;
  const SPEEDS = ["Lenta", "Normale", "Veloce"];
  const SPEED_DELAY = [2200, 1400, 800];
  const BUDGETS = [500, 1000, 2000, 5000, 10000];
  const C = { BG: "#0E2A20", FELT: "#1B6B43", FELT_DARK: "#145233", RIM: "#5D3A1A", GOLD: "#F2C14E",
    RED: "#C62828", INK: "#212121", BACK: "#1E4E9C" };
  const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", sans-serif';
  const app = document.getElementById("app");

  // ---------- impostazioni e salvataggio ----------
  function loadJSON(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; }
  }
  function saveJSON(key, v) {
    try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* spazio finito: pazienza */ }
  }
  const settings = Object.assign({ variant: "HOLDEM", players: 4, budget: 1000, level: P.MISTI, speed: 0 },
    loadJSON("poker.settings") || {});
  const saveSettings = () => saveJSON("poker.settings", settings);

  // ---------- piccoli aiuti ----------
  function el(tag, props, ...kids) {
    const e = document.createElement(tag);
    if (props) for (const k in props) {
      if (k === "class") e.className = props[k];
      else if (k === "html") e.innerHTML = props[k];
      else if (k.startsWith("on")) e.addEventListener(k.slice(2), props[k]);
      else if (props[k] !== undefined && props[k] !== false) e.setAttribute(k, props[k] === true ? "" : props[k]);
    }
    for (const kid of kids) if (kid != null) e.append(kid);
    return e;
  }
  function button(text, primary, onclick) {
    return el("button", { class: primary ? "primary" : "", onclick }, text);
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  /** Testo delle carte con i semi rossi colorati. */
  const cardsHtml = cs => cs.map(c => P.isRed(c) ? '<span class="red">' + esc(P.cardText(c)) + "</span>" : esc(P.cardText(c))).join(" ");

  /** Il testo dei pulsanti si rimpicciolisce se non ci sta (schermi stretti). */
  const measure = document.createElement("canvas").getContext("2d");
  function fitButtons(root) {
    for (const b of root.querySelectorAll("button")) {
      if (b.dataset.fixed) continue;
      b.style.fontSize = "";
      const cs = getComputedStyle(b);
      const room = b.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 2;
      if (room <= 0) continue;
      let size = parseFloat(cs.fontSize);
      const width = s => { measure.font = cs.fontWeight + " " + s + "px " + cs.fontFamily; return measure.measureText(b.textContent).width; };
      while (width(size) > room && size > 10) size -= 0.5;
      if (size !== parseFloat(cs.fontSize)) b.style.fontSize = size + "px";
    }
  }

  // ---------- finestre ----------
  let modal = null;
  function showModal(title, bodyHtml, buttons) {
    closeModal();
    const btns = el("div", { class: "btns" });
    for (const [label, fn] of buttons) btns.append(button(label, false, () => { closeModal(); if (fn) fn(); }));
    modal = el("div", { class: "modal-back" },
      el("div", { class: "modal" }, el("h2", null, title), el("div", { class: "body", html: bodyHtml }), btns));
    document.body.append(modal);
  }
  function closeModal() {
    if (modal) modal.remove();
    modal = null;
  }

  // ---------- menu ----------
  function showMenu() {
    stopTimer();
    game = null;
    localStorage.removeItem("poker.game");
    app.innerHTML = "";
    const inner = el("div", { class: "menu-inner" });
    app.append(el("div", { class: "screen", id: "menu" }, inner));

    inner.append(el("h1", null, "♠︎ Poker Allenamento"),
      el("div", { class: "sub" }, "Gioca contro il computer per imparare. Niente soldi veri."));

    inner.append(el("div", { class: "section" }, "Tipo di poker"));
    const bHoldem = button("Texas Hold'em", false, () => { settings.variant = "HOLDEM"; refresh(); });
    const bItal = button("Poker italiano", false, () => { settings.variant = "ITALIANO"; refresh(); });
    inner.append(el("div", { class: "row" }, bHoldem, bItal));
    const typeInfo = el("div", { class: "info" });
    inner.append(typeInfo);

    inner.append(el("div", { class: "section" }, "Giocatori al tavolo"));
    const minus = button("−", false, () => { if (settings.players > 2) settings.players--; refresh(); });
    const plus = button("+", false, () => { if (settings.players < 6) settings.players++; refresh(); });
    const count = el("div", { class: "count" });
    count.style.flex = "2 1 0";
    inner.append(el("div", { class: "row" }, minus, count, plus));

    inner.append(el("div", { class: "section" }, "Avversari"));
    const bMixed = button("Livelli diversi", false, () => { settings.level = P.MISTI; refresh(); });
    const bSame = button("Tutti uguali", false, () => { if (settings.level === P.MISTI) settings.level = 1; refresh(); });
    inner.append(el("div", { class: "row" }, bMixed, bSame));
    const lvButtons = P.LEVELS.map((name, i) => button(name, false, () => { settings.level = i; refresh(); }));
    const lvRow = el("div", { class: "row" }, ...lvButtons);
    inner.append(lvRow);
    const levelInfo = el("div", { class: "info" });
    inner.append(levelInfo);

    inner.append(el("div", { class: "section" }, "Velocità del computer"));
    const spButtons = SPEEDS.map((name, i) => button(name, false, () => { settings.speed = i; refresh(); }));
    inner.append(el("div", { class: "row" }, ...spButtons));

    inner.append(el("div", { class: "section" }, "Budget iniziale"));
    const bButtons = BUDGETS.map(v => {
      const b = button(P.eur(v), false, () => { settings.budget = v; refresh(); });
      b.style.fontSize = "13px";
      b.style.padding = "10px 2px";
      return b;
    });
    const bRow = el("div", { class: "row" }, ...bButtons);
    bRow.style.gap = "6px";
    inner.append(bRow);
    const budgetInfo = el("div", { class: "info" });
    inner.append(budgetInfo);

    const play = button("Gioca", true, startGame);
    play.classList.add("wide", "big");
    play.style.marginTop = "28px";
    const ranks = button("Classifica dei punti", false, () => showRankings(settings.variant === "ITALIANO", 11 - settings.players));
    ranks.classList.add("wide");
    inner.append(play, ranks);

    const set = (b, on) => b.classList.toggle("primary", on);
    function refresh() {
      set(bHoldem, settings.variant === "HOLDEM");
      set(bItal, settings.variant === "ITALIANO");
      count.textContent = settings.players;
      minus.disabled = settings.players <= 2;
      plus.disabled = settings.players >= 6;
      set(bMixed, settings.level === P.MISTI);
      set(bSame, settings.level !== P.MISTI);
      lvRow.style.display = settings.level === P.MISTI ? "none" : "";
      lvButtons.forEach((b, i) => set(b, settings.level === i));
      spButtons.forEach((b, i) => set(b, settings.speed === i));
      bButtons.forEach((b, i) => set(b, BUDGETS[i] === settings.budget));
      levelInfo.textContent = settings.level === P.MISTI ? "Al tavolo ci sono principianti (★), medi (★★) ed esperti (★★★)."
        : settings.level === 0 ? "Principianti: vedono spesso, puntano a caso e sbagliano il cambio. Ideale per iniziare."
          : settings.level === 1 ? "Medi: giocano in modo ragionevole, con qualche bluff."
            : "Esperti: valutano bene la mano, rispettano le puntate forti e puntano con criterio.";
      const unit = Math.max(2, Math.floor(settings.budget / 100 / 2) * 2);
      if (settings.variant === "HOLDEM") {
        typeInfo.textContent = "Due carte a te, cinque in comune. Senza limite di puntata.";
        budgetInfo.textContent = "Soldi finti. Bui: piccolo " + P.eur(unit / 2) + ", grande " + P.eur(unit) + ".";
      } else {
        const low = 11 - settings.players;
        typeInfo.textContent = "Cinque carte e un cambio. In " + settings.players + " si gioca con " + (15 - low) * 4
          + " carte, dal " + P.rankLabel(low) + " all'asso. Si apre con coppia di J o meglio. Il colore batte il full.";
        budgetInfo.textContent = "Soldi finti. Invito: " + P.eur(unit) + " a testa ogni mano.";
      }
      saveSettings();
    }
    refresh();
  }

  // ---------- partita ----------
  let game = null, timer = null, raiseAmount = -1;
  let canvas, ctx, titleEl, statusEl, controlsEl, speedBtn;
  const selected = new Set();
  let selecting = false;
  let humanCards = [];

  function stopTimer() {
    if (timer) clearTimeout(timer);
    timer = null;
  }

  function startGame() {
    game = new P.Game(settings.variant, settings.players, settings.budget, settings.level);
    raiseAmount = -1;
    buildGameScreen();
    game.startHand();
    update();
  }

  function resumeGame(g) {
    game = g;
    raiseAmount = -1;
    buildGameScreen();
    update();
  }

  function buildGameScreen() {
    closeModal();
    app.innerHTML = "";
    titleEl = el("div", { id: "title" });
    speedBtn = button("", false, () => {
      settings.speed = (settings.speed + 1) % SPEEDS.length;
      saveSettings();
      speedBtn.textContent = "▶ " + SPEEDS[settings.speed];
      // Se il computer stava per muovere, riparte con il nuovo tempo.
      if (game && game.phase !== "HAND_OVER" && !game.waitingForHuman()) {
        stopTimer();
        timer = setTimeout(tick, SPEED_DELAY[settings.speed]);
      }
    });
    speedBtn.textContent = "▶ " + SPEEDS[settings.speed];
    const bar = el("div", { class: "bar" },
      button("‹ Menu", false, askExit), titleEl, speedBtn,
      button("Punti", false, () => showRankings(game.italian, game.lowRank)));
    bar.children[0].style.flex = "1 1 0";
    titleEl.style.flex = "1.5 1 0";
    speedBtn.style.flex = "1.15 1 0";
    bar.children[3].style.flex = "0.85 1 0";
    canvas = el("canvas", { id: "table" });
    ctx = canvas.getContext("2d");
    const wrap = el("div", { id: "tableWrap" }, canvas);
    statusEl = el("div", { id: "status" });
    controlsEl = el("div", { id: "controls" });
    app.append(el("div", { class: "screen", id: "game" }, bar, wrap, statusEl, controlsEl));
    new ResizeObserver(() => drawTable()).observe(wrap);
    canvas.addEventListener("click", onTableClick);
    fitButtons(bar);
  }

  function askExit() {
    showModal("Tornare al menu?", "La partita in corso andrà persa.", [["Continua", null], ["Esci", showMenu]]);
  }

  const tick = () => {
    timer = null;
    if (!game) return;
    game.stepComputer();
    raiseAmount = -1;
    update();
  };

  /** Aggiorna lo schermo, salva la partita e fa proseguire il computer quando tocca a lui. */
  function update() {
    stopTimer();
    if (!game) return;
    selecting = game.phase === "DRAW" && game.waitingForHuman();
    if (!selecting) selected.clear();
    drawTable();
    titleEl.innerHTML = (game.italian ? "Poker italiano" : "Texas Hold'em") + "<br>Mano " + game.handNumber;
    statusEl.innerHTML = game.phase === "HAND_OVER" ? handOverHtml() : lastLogHtml();
    showControls();
    saveJSON("poker.game", game);
    if (game.phase === "HAND_OVER") return;
    if (!game.waitingForHuman()) timer = setTimeout(tick, SPEED_DELAY[settings.speed]);
  }

  function lastLogHtml() {
    const l = game.log;
    return l.slice(-2).map(esc).join("<br>");
  }

  /** A fine mano: solo se hai vinto o perso e quanto. I dettagli sono in "Com'è andata". */
  function handOverHtml() {
    const r = game.result;
    if (!r) return lastLogHtml();
    if (r.noOpen) return esc(r.lines[0]) + "<br>" + esc(r.lines[1]);
    let head, cls;
    if (game.isGameOver()) {
      const won = game.humanWonTable();
      head = won ? "Hai vinto il tavolo!" : "Hai finito i soldi: partita finita";
      cls = won ? "ok" : "warn";
    } else {
      const net = r.net[0];
      head = net > 0 ? "Hai vinto " + P.eur(net) : net < 0 ? "Hai perso " + P.eur(-net) : "Sei in pari";
      cls = net > 0 ? "ok" : net < 0 ? "warn" : "";
    }
    return '<span class="head ' + cls + '">' + esc(head) + "</span>" + (r.lines.length ? "<br>" + esc(r.lines[r.lines.length - 1]) : "");
  }

  // ---------- comandi ----------
  function showControls() {
    controlsEl.innerHTML = "";
    const me = game.human;
    if (game.phase === "HAND_OVER") {
      const r = el("div", { class: "row" });
      if (game.result && !game.result.noOpen) r.append(button("Com'è andata", false, showResult));
      if (game.isGameOver()) r.append(button("Nuova partita", true, startGame));
      else r.append(button(game.result && game.result.noOpen ? "Ridai le carte" : "Prossima mano", true, nextHand));
      controlsEl.append(r);
      fitButtons(controlsEl);
      return;
    }
    if (!game.waitingForHuman()) {
      const p = game.current();
      controlsEl.append(el("div", { class: "wait" },
        p ? (game.phase === "DRAW" ? p.name + " sta cambiando…" : "Tocca a " + p.name + "…") : ""));
      return;
    }
    if (game.phase === "DRAW") {
      controlsEl.append(el("div", { class: "hint" }, "Tocca le carte da cambiare (al massimo 4)"));
      const n = selected.size;
      const go = button(n === 0 ? "Servito (non cambio)" : "Cambia " + n + (n === 1 ? " carta" : " carte"), true, () => {
        game.draw([...selected]);
        selected.clear();
        update();
      });
      controlsEl.append(el("div", { class: "row" }, go));
      return;
    }

    const toCall = game.toCall(me);
    const canRaise = game.canRaise(me);
    const min = game.minRaiseTo(me), max = game.maxRaiseTo(me);
    // Ogni volta che tocca a te si riparte dalla proposta: il doppio di quanto serve per vedere.
    if (raiseAmount < min || raiseAmount > max) raiseAmount = defaultRaise();

    let raiseBtn = null;
    if (canRaise) {
      const step = Math.max(1, game.unit);
      const slider = el("input", { type: "range", min: 0, max: SEEK_MAX, step: 1 });
      const less = button("−", false, () => setRaise(raiseAmount === max ? Math.floor((max - 1) / step) * step : raiseAmount - step));
      const more = button("+", false, () => setRaise(raiseAmount + step));
      less.classList.add("pm");
      more.classList.add("pm");
      const sw = el("div", { class: "slider" }, slider);
      controlsEl.append(el("div", { class: "row" }, less, sw, more));
      const quick = el("div", { class: "row quick" },
        button(toCall > 0 ? "Doppio" : "Minimo", false, () => setRaise(defaultRaise())),
        button("½ Piatto", false, () => setRaise(game.currentBet + Math.floor((game.pot() + toCall) / 2))),
        button("Piatto", false, () => setRaise(game.currentBet + game.pot() + toCall)),
        button("Tutto", false, () => setRaise(max)));
      controlsEl.append(quick);
      raiseBtn = button(raiseText(raiseAmount, max), true, () => {
        const to = raiseAmount;
        raiseAmount = -1;
        game.raiseTo(to);
        update();
      });
      const show = () => {
        raiseBtn.textContent = raiseText(raiseAmount, max);
        less.disabled = raiseAmount <= min;
        more.disabled = raiseAmount >= max;
        slider.style.setProperty("--p", (slider.value / SEEK_MAX * 100) + "%");
        fitButtons(raiseBtn.parentElement || controlsEl);
      };
      function setRaise(v) {
        if (v < max) v = Math.round(v / step) * step;
        raiseAmount = Math.max(min, Math.min(max, v));
        slider.value = toProgress(raiseAmount, min, max);
        show();
      }
      slider.addEventListener("input", () => {
        raiseAmount = fromProgress(+slider.value, min, max);
        show();
      });
      slider.value = toProgress(raiseAmount, min, max);
      controlsEl._show = show;
    }

    const r = el("div", { class: "row" });
    if (toCall > 0) r.append(button("Lascia", false, () => { raiseAmount = -1; game.fold(); update(); }));
    const callText = toCall === 0 ? "Vedo gratis" : toCall >= me.chips ? "All-in " + P.eur(toCall) : "Vedo " + P.eur(toCall);
    r.append(button(callText, !canRaise, () => { raiseAmount = -1; game.checkOrCall(); update(); }));
    if (raiseBtn) {
      raiseBtn.style.flex = "1.2 1 0";
      r.append(raiseBtn);
    } else if (game.openingRound()) {
      const no = button("Apri (serve JJ)", false, null);
      no.disabled = true;
      no.style.flex = "1.2 1 0";
      r.append(no);
    }
    controlsEl.append(r);
    if (controlsEl._show) { controlsEl._show(); controlsEl._show = null; }
    fitButtons(controlsEl);
  }

  function nextHand() {
    game.startHand();
    update();
  }

  /** La puntata proposta: il doppio della quota per vedere (o il minimo se non c'è niente da vedere). */
  function defaultRaise() {
    const me = game.human;
    const min = game.minRaiseTo(me), max = game.maxRaiseTo(me);
    const toCall = game.toCall(me);
    const want = toCall > 0 ? me.bet + 2 * toCall : min;
    return Math.max(min, Math.min(max, want));
  }

  // Cursore non lineare: più preciso sulle cifre basse, che sono le più usate.
  const SEEK_MAX = 1000;
  function fromProgress(prog, min, max) {
    if (prog >= SEEK_MAX) return max;
    const t = prog / SEEK_MAX;
    const step = Math.max(1, game.unit);
    const v = min + Math.round((max - min) * t * t / step) * step;
    return Math.max(min, Math.min(max, v));
  }
  function toProgress(v, min, max) {
    if (max <= min) return SEEK_MAX;
    return Math.round(Math.sqrt((v - min) / (max - min)) * SEEK_MAX);
  }
  function raiseText(amount, max) {
    const a = P.eur(amount);
    if (amount >= max) return "All-in " + a;
    if (game.openingRound()) return "Apro " + a;
    if (game.currentBet === 0) return "Punto " + a;
    return "Rilancio a " + a;
  }

  // ---------- finestra di fine mano ----------
  function showResult() {
    const r = game.result;
    const net = r.net[0];
    const title = net > 0 ? "Hai vinto " + P.eur(net) : net < 0 ? "Hai perso " + P.eur(-net) : "Sei in pari";
    let h = r.lines.map(s => "<p>" + esc(s) + "</p>").join("");
    h += "<h3>Le carte</h3>";
    if (!game.italian) h += "<p>Carte in comune: " + cardsHtml(game.board) + "</p>";
    game.players.forEach((p, i) => {
      if (!p.hand.length) return;
      const v = game.currentValue(p);
      let vn = v ? P.valueName(v) : "";
      if (v && !p.folded && P.kickers(v)) {
        // Se un altro ha lo stesso punto, decide la carta di spareggio: la mostro.
        for (const o of game.players) {
          const ov = o !== p && P.inHand(o) && o.hand.length ? game.currentValue(o) : null;
          if (ov && P.valueName(ov) === vn) { vn += ", poi " + P.kickers(v); break; }
        }
      }
      h += '<p class="' + (r.winners.includes(i) ? "win" : "") + '">' + esc(p.name) + ": " + cardsHtml(p.hand)
        + " — " + esc(vn) + (p.folded ? " (ha lasciato)" : "") + "</p>";
    });
    if (r.advice.length) {
      h += "<h3>Le tue scelte</h3>";
      for (const s of r.advice) {
        // Prima riga: il giudizio, colorato. Le altre: la spiegazione.
        const nl = s.indexOf("\n");
        const head = nl < 0 ? s : s.slice(0, nl);
        const cls = s.startsWith("⚠") ? "warn" : s.startsWith("↑") ? "up" : s.startsWith("✓") ? "ok" : "neutral";
        h += '<div class="adv"><div class="h ' + cls + '">' + esc(head) + "</div>"
          + (nl >= 0 ? '<div class="d">' + esc(s.slice(nl + 1)) + "</div>" : "") + "</div>";
      }
      h += "<h3>Come leggere i numeri</h3><div class=\"note\">"
        + "<p>Probabilità di vincere: su 100 mani uguali a questa, quante ne avresti vinte arrivando fino in fondo.</p>"
        + "<p>Quanto serviva: se paghi 20 € per giocarti un piatto di 100 €, ti basta vincere 1 volta su 5 (20%) per andare in pari. "
        + "Se le tue probabilità sono più alte, vedere conviene; se sono più basse, conviene lasciare.</p>"
        + "<p>Le probabilità sono calcolate come se gli avversari avessero carte qualsiasi: quando qualcuno punta forte, "
        + "di solito ha una buona mano e le tue probabilità vere sono un po' più basse.</p></div>";
    }
    const btns = [["Guarda il tavolo", null]];
    if (!game.isGameOver()) btns.push(["Prossima mano", nextHand]);
    showModal(title, h, btns);
  }

  // ---------- classifica dei punti ----------
  function showRankings(it, lowRank) {
    const low = P.rankLabel(lowRank);
    const rows = it ? [
      ["Scala reale massima", "10 J Q K A dello stesso seme"],
      ["Scala reale", "cinque carte in fila dello stesso seme"],
      ["Poker", "quattro carte uguali"],
      ["Colore", "cinque carte dello stesso seme (batte il full!)"],
      ["Full", "un tris e una coppia"],
      ["Scala", "cinque carte in fila; la più bassa è A " + low + " " + P.rankLabel(lowRank + 1) + " "
        + P.rankLabel(lowRank + 2) + " " + P.rankLabel(lowRank + 3)],
      ["Tris", "tre carte uguali"],
      ["Doppia coppia", "due coppie"],
      ["Coppia", "due carte uguali"],
      ["Carta alta", "nessun punto: conta la carta più alta"],
    ] : [
      ["Scala reale", "10 J Q K A dello stesso seme"],
      ["Scala colore", "cinque carte in fila dello stesso seme"],
      ["Poker", "quattro carte uguali"],
      ["Full", "un tris e una coppia"],
      ["Colore", "cinque carte dello stesso seme"],
      ["Scala", "cinque carte in fila; la più bassa è A 2 3 4 5"],
      ["Tris", "tre carte uguali"],
      ["Doppia coppia", "due coppie"],
      ["Coppia", "due carte uguali"],
      ["Carta alta", "nessun punto: conta la carta più alta"],
    ];
    let h = "<p>Dal punto più forte al più debole:</p>";
    rows.forEach((r, i) => { h += '<div class="rank-name">' + (i + 1) + ". " + esc(r[0]) + '</div><div class="rank-desc">' + esc(r[1]) + "</div>"; });
    if (it) {
      h += "<p><br>Per aprire serve almeno una coppia di J. Se nessuno apre, si rimescola e il piatto resta.</p>"
        + "<p>A parità di punto vince il seme: cuori <span class=\"red\">♥︎</span>, quadri <span class=\"red\">♦︎</span>, fiori ♣︎, picche ♠︎.</p>"
        + "<p>Mazzo: " + (15 - lowRank) * 4 + " carte, dal " + low + " all'asso.</p>";
    } else {
      h += "<p><br>Vale la miglior combinazione di 5 carte tra le tue 2 e le 5 in comune.</p>";
    }
    showModal("Classifica dei punti · " + (it ? "Poker italiano" : "Texas Hold'em"), h, [["Chiudi", null]]);
  }

  // ---------- tavolo disegnato ----------
  let U = 1; // unità grafica: pixel riscalati sulle dimensioni reali del tavolo

  function font(size, bold) { ctx.font = (bold ? "bold " : "") + size + "px " + FONT; }
  function text(s, x, y, color, align) {
    ctx.fillStyle = color;
    ctx.textAlign = align || "center";
    ctx.fillText(s, x, y);
  }
  function fit(s, maxW) {
    if (ctx.measureText(s).width <= maxW) return s;
    while (s.length > 3 && ctx.measureText(s + "…").width > maxW) s = s.slice(0, -1);
    return s + "…";
  }
  function rrect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function ellipse(cx, cy, rx, ry) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(0, rx), Math.max(0, ry), 0, 0, Math.PI * 2);
  }

  function drawTable() {
    if (!canvas || !game) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (w === 0 || h === 0) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = C.BG;
    ctx.fillRect(0, 0, w, h);
    ctx.textBaseline = "alphabetic";
    // Tutto si ridimensiona sullo spazio disponibile.
    U = Math.max(0.62, Math.min(1.35, Math.min(w / 380, h / 600)));
    const u = U;

    // In basso: le tue carte e le tue informazioni. Lo spazio si calcola per primo.
    const me = game.human;
    const slots = game.italian ? 5 : 2;
    const hgap = 6 * u;
    let hcw = (Math.min(w, 560) - 16 * u - (slots - 1) * hgap) / slots;
    const hch = Math.min(hcw * 1.4, h * 0.2, 125 * u);
    hcw = hch / 1.4;
    const lift = 12 * u;
    const infoBlock = 42 * u;
    const humanBlock = hch + lift + 14 * u + infoBlock;

    const top = 4 * u;
    const tableBottom = h - humanBlock;
    const tw = Math.min(w, Math.max(380, (tableBottom - top) * 1.6)); // su schermi larghi il tavolo non si allunga troppo
    const cx = w / 2, cy = (top + tableBottom) / 2;
    const rx = tw / 2 - 6 * u, ry = (tableBottom - top) / 2;

    // Tavolo
    ctx.fillStyle = C.RIM; ellipse(cx, cy, rx, ry); ctx.fill();
    ctx.fillStyle = C.FELT; ellipse(cx, cy, rx - 9 * u, ry - 9 * u); ctx.fill();
    ctx.strokeStyle = C.FELT_DARK; ctx.lineWidth = 2 * u; ellipse(cx, cy, rx - 23 * u, ry - 23 * u); ctx.stroke();

    const result = game.phase === "HAND_OVER" ? game.result : null;
    const reveal = !!(result && result.showdown);

    // Posti degli avversari, nella metà alta del tavolo, distribuiti in modo uniforme.
    const opp = game.players.filter(p => !p.human);
    const k = opp.length;
    const rowW = 2 * rx - 8 * u;
    const colW = rowW / Math.max(k, 2);
    const bw = Math.min(colW - 6 * u, tw * 0.30, 124 * u), bh = 52 * u;
    const seatCardH = (game.italian ? bw * 0.2 : bw * 0.26) * 1.4 * 1.25;
    const seatRy = Math.max(0, ry - bh / 2 - seatCardH - 2 * u);
    const sxs = [], sys = [];
    let lowestSeat = cy - seatRy + bh / 2;
    for (let i = 0; i < k; i++) {
      const x = k === 1 ? cx : cx - rowW / 2 + (i + 0.5) * (rowW / k);
      const dx = (x - cx) / Math.max(1, rx - bw * 0.35);
      const yOnArc = Math.sqrt(Math.max(0.15, 1 - dx * dx));
      sxs.push(x);
      sys.push(cy - seatRy * yOnArc);
      lowestSeat = Math.max(lowestSeat, sys[i] + bh / 2);
    }

    // Centro: carte comuni e piatto, sotto i posti degli avversari
    const freeTop = lowestSeat + 22 * u;
    const freeBottom = cy + ry - 34 * u;
    const potSize = 17 * u;
    let centerY;
    if (!game.italian) {
      const gap = 5 * u;
      let cw = Math.min((tw * 0.7 - 4 * gap) / 5, 52 * u);
      const chh = Math.min(cw * 1.4, Math.max(30 * u, freeBottom - freeTop - potSize - 12 * u));
      cw = chh / 1.4;
      const total = 5 * cw + 4 * gap;
      const x0 = cx - total / 2;
      const block = chh + 10 * u + potSize;
      const y0 = Math.max(freeTop, (freeTop + freeBottom - block) / 2);
      for (let i = 0; i < 5; i++) {
        const x = x0 + i * (cw + gap);
        if (i < game.board.length) drawCard(game.board[i], x, y0, cw, chh, true, false, false);
        else {
          ctx.strokeStyle = "rgba(255,255,255,.33)";
          ctx.lineWidth = 1.5 * u;
          rrect(x, y0, cw, chh, 5 * u);
          ctx.stroke();
        }
      }
      centerY = y0 + chh + 10 * u + potSize;
    } else {
      const block = potSize + 44 * u;
      centerY = Math.max(freeTop, (freeTop + freeBottom - block) / 2) + potSize;
      font(12 * u, false);
      text("Mazzo da " + game.deckSize() + " · apertura con J", cx, centerY + 24 * u, "rgba(255,255,255,.67)");
      if (game.opener >= 0 && game.phase !== "HAND_OVER")
        text("Ha aperto: " + game.players[game.opener].name, cx, centerY + 42 * u, "rgba(255,255,255,.67)");
    }
    let pot = game.pot();
    if (result) pot = result.noOpen ? game.carry : result.won.reduce((a, b) => a + b, 0);
    font(potSize, true);
    text((result && !result.noOpen ? "Piatto vinto " : "Piatto ") + P.eur(pot), cx, centerY, C.GOLD);

    for (let i = 0; i < k; i++) drawSeat(opp[i], sxs[i], sys[i], bw, bh, reveal, result, cx, cy);

    // La tua puntata, in basso sul tavolo
    const myBetY = cy + ry - 20 * u;
    if (me.bet > 0) drawBet(me.bet, cx, myBetY);
    if (game.dealer === 0) drawDealer(cx + 70 * u, myBetY - 5 * u);

    // Tu: informazioni e carte
    const infoY = tableBottom + 18 * u;
    font(15 * u, true);
    let info = "Tu · " + P.eur(me.chips);
    if (me.lastAction) info += " · " + me.lastAction;
    if (me.out) info = "Tu · eliminato";
    text(fit(info, w - 12 * u), cx, infoY, game.waitingForHuman() ? C.GOLD : "#fff");
    const v = game.currentValue(me);
    if (v && !me.folded) {
      font(13 * u, false);
      text(fit("Il tuo punto: " + P.valueName(v), w - 12 * u), cx, infoY + 19 * u, "rgba(255,255,255,.8)");
    }

    humanCards = [];
    const n = me.hand.length;
    if (n > 0) {
      const total = n * hcw + (n - 1) * hgap;
      const x0 = cx - total / 2;
      const y0 = h - 6 * u - hch;
      for (let i = 0; i < n; i++) {
        const sel = selecting && selected.has(i);
        const l = sel ? lift : 0;
        const r = { x: x0 + i * (hcw + hgap), y: y0 - l, w: hcw, h: hch };
        humanCards.push(r);
        drawCard(me.hand[i], r.x, r.y, r.w, r.h, true, sel, me.folded);
      }
    }
  }

  function drawSeat(p, sx, sy, bw, bh, reveal, result, cx, cy) {
    const u = U;
    const idx = game.index(p);
    const turn = game.toAct === idx && game.phase !== "HAND_OVER";
    const winner = !!(result && result.winners.includes(idx));
    const alpha = p.out || p.folded ? 0.45 : 1;
    const shown = (reveal && P.inHand(p)) || winner;

    // Carte sopra il riquadro
    const n = p.hand.length;
    if (n > 0 && !p.out) {
      let cw = n === 2 ? bw * 0.26 : bw * 0.2;
      if (shown) cw *= 1.25;
      const chh = cw * 1.4;
      const step = n === 2 ? cw + 3 * u : cw * (shown ? 0.78 : 0.62);
      const total = step * (n - 1) + cw;
      const x0 = sx - total / 2, y0 = sy - bh / 2 - chh + 6 * u;
      for (let i = 0; i < n; i++) drawCard(p.hand[i], x0 + i * step, y0, cw, chh, shown, false, p.folded);
    }

    // Riquadro
    ctx.globalAlpha = 0.9 * alpha;
    ctx.fillStyle = "#102018";
    rrect(sx - bw / 2, sy - bh / 2, bw, bh, 10 * u);
    ctx.fill();
    ctx.globalAlpha = 1;
    if (turn || winner) {
      ctx.strokeStyle = C.GOLD;
      ctx.lineWidth = 2.5 * u;
      rrect(sx - bw / 2, sy - bh / 2, bw, bh, 10 * u);
      ctx.stroke();
    }
    const maxText = bw - 8 * u;
    const f = Math.min(1, bw / (112 * u)); // testo proporzionato al riquadro
    ctx.globalAlpha = alpha;
    font(12.5 * u * Math.max(f, 0.8), true);
    const stars = p.level === 0 ? "★" : p.level === 1 ? "★★" : "★★★";
    let title = p.name + " " + stars;
    if (ctx.measureText(title).width > maxText) title = p.name;
    text(fit(title, maxText), sx, sy - 9 * u, "#fff");
    font(11.5 * u * f, false);
    text(P.eur(p.chips), sx, sy + 5 * u, "#DDE8E0");
    let label = p.out ? "Eliminato" : p.lastAction;
    if (result && shown && result.values[idx]) label = P.valueName(result.values[idx]);
    font(11 * u * f, false);
    text(fit(label, maxText), sx, sy + 19 * u, winner ? C.GOLD : "#B8C9BF");
    ctx.globalAlpha = 1;

    if (game.dealer === idx) drawDealer(sx + bw / 2 - 2 * u, sy - bh / 2 + 2 * u);
    if (p.bet > 0) drawBet(p.bet, sx + (cx - sx) * 0.5, sy + bh / 2 + (cy - sy) * 0.35 + 8 * u);
  }

  function drawBet(amount, x, y) {
    const u = U;
    ctx.fillStyle = C.RED;
    ctx.beginPath(); ctx.arc(x - 18 * u, y - 5 * u, 7 * u, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5 * u;
    ctx.beginPath(); ctx.arc(x - 18 * u, y - 5 * u, 5 * u, 0, Math.PI * 2); ctx.stroke();
    font(13 * u, true);
    text(P.eur(amount), x - 8 * u, y, "#fff", "left");
  }

  function drawDealer(x, y) {
    const u = U;
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(x, y, 9 * u, 0, Math.PI * 2); ctx.fill();
    font(11 * u, true);
    text("D", x, y + 4 * u, C.INK);
  }

  function drawCard(card, x, y, w, h, faceUp, sel, dim) {
    const u = U;
    const rad = w * 0.1;
    if (!faceUp) {
      ctx.fillStyle = "#fff";
      rrect(x, y, w, h, rad); ctx.fill();
      const inset = Math.max(1.5 * u, w * 0.07);
      ctx.fillStyle = C.BACK;
      rrect(x + inset, y + inset, w - 2 * inset, h - 2 * inset, rad * 0.7); ctx.fill();
      ctx.save();
      rrect(x + inset, y + inset, w - 2 * inset, h - 2 * inset, rad * 0.7); ctx.clip();
      ctx.strokeStyle = "rgba(255,255,255,.33)"; ctx.lineWidth = 1;
      const bh = h - 2 * inset;
      ctx.beginPath();
      for (let lx = x + inset - bh; lx < x + w; lx += 5 * u) { ctx.moveTo(lx, y + h - inset); ctx.lineTo(lx + bh, y + inset); }
      ctx.stroke();
      ctx.restore();
      return;
    }
    ctx.fillStyle = sel ? "#FFE9E9" : "#fff";
    rrect(x, y, w, h, rad); ctx.fill();
    ctx.strokeStyle = sel ? C.RED : "#9E9E9E";
    ctx.lineWidth = sel ? 3 * u : 1;
    rrect(x, y, w, h, rad); ctx.stroke();
    const color = P.isRed(card) ? C.RED : C.INK;
    const fs = w * 0.34;
    font(fs, true);
    text(P.rankLabel(card.rank), x + w * 0.08, y + fs, color, "left");
    drawSuit(card.suit, x + w * 0.08, y + fs * 1.2, fs * 0.75, color);
    const big = w * 0.5;
    drawSuit(card.suit, x + w - big - w * 0.1, y + h - big - h * 0.08, big, color);
    if (sel) {
      font(Math.max(9 * u, w * 0.16), true);
      text("CAMBIA", x + w / 2, y - 4 * u, C.RED);
    }
    if (dim) {
      ctx.fillStyle = "rgba(0,0,0,.53)";
      rrect(x, y, w, h, rad); ctx.fill();
    }
  }

  /** Disegna un seme nel quadrato (x, y, size). */
  function drawSuit(suit, x, y, s, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    switch (suit) {
      case 0: // cuori
        ctx.moveTo(x + 0.5 * s, y + 0.95 * s);
        ctx.bezierCurveTo(x - 0.15 * s, y + 0.5 * s, x + 0.05 * s, y - 0.05 * s, x + 0.5 * s, y + 0.25 * s);
        ctx.bezierCurveTo(x + 0.95 * s, y - 0.05 * s, x + 1.15 * s, y + 0.5 * s, x + 0.5 * s, y + 0.95 * s);
        break;
      case 1: // quadri
        ctx.moveTo(x + 0.5 * s, y);
        ctx.lineTo(x + 0.88 * s, y + 0.5 * s);
        ctx.lineTo(x + 0.5 * s, y + s);
        ctx.lineTo(x + 0.12 * s, y + 0.5 * s);
        break;
      case 2: // fiori
        for (const [ax, ay] of [[0.5, 0.27], [0.26, 0.58], [0.74, 0.58]]) {
          ctx.moveTo(x + ax * s + 0.22 * s, y + ay * s);
          ctx.arc(x + ax * s, y + ay * s, 0.22 * s, 0, Math.PI * 2);
        }
        ctx.moveTo(x + 0.5 * s, y + 0.45 * s);
        ctx.lineTo(x + 0.66 * s, y + s);
        ctx.lineTo(x + 0.34 * s, y + s);
        break;
      default: // picche
        ctx.moveTo(x + 0.5 * s, y);
        ctx.bezierCurveTo(x + 1.15 * s, y + 0.45 * s, x + 0.9 * s, y + 0.95 * s, x + 0.5 * s, y + 0.68 * s);
        ctx.bezierCurveTo(x + 0.1 * s, y + 0.95 * s, x - 0.15 * s, y + 0.45 * s, x + 0.5 * s, y);
        ctx.moveTo(x + 0.5 * s, y + 0.55 * s);
        ctx.lineTo(x + 0.68 * s, y + s);
        ctx.lineTo(x + 0.32 * s, y + s);
    }
    ctx.closePath();
    ctx.fill("nonzero");
  }

  function onTableClick(e) {
    if (!selecting) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    for (let i = 0; i < humanCards.length; i++) {
      const r = humanCards[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y - 14 * U && y <= r.y + r.h) {
        if (selected.has(i)) selected.delete(i);
        else if (selected.size < 4) selected.add(i);
        drawTable();
        showControls();
        break;
      }
    }
  }

  // ---------- avvio ----------
  // Se c'era una partita in corso (iPhone chiude le app in background), riparte da lì.
  const saved = loadJSON("poker.game");
  try {
    if (saved && saved.players) {
      try { resumeGame(P.Game.restore(saved)); } catch (e) { localStorage.removeItem("poker.game"); showMenu(); }
    } else showMenu();
  } catch (e) {
    if (window.mostraAiuto) window.mostraAiuto(e.message);
  }

  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
})();
