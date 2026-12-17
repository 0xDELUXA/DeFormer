/* DeFormer project page: rendering, routing, figures and the audio player.
 * Content and numbers come from assets/data/content.js; examples from examples.js. */
(function () {
  "use strict";
  var C = window.DEFORMER_CONTENT;
  var X = window.DEFORMER_EXAMPLES;
  var STEMS = C.stems;
  var SLOT_ORDER = ["drums", "bass", "vocals", "piano", "ac_guitar", "e_guitar", "wind", "pitched_perc", "keys", "sitar", "sfx", "strings"];
  var SVGNS = "http://www.w3.org/2000/svg";
  var BASE = (function () {
    try { var cs = document.currentScript; if (cs && cs.src && /^https?:/.test(cs.src)) return new URL("../", cs.src).href; } catch (e) {}
    return "";
  })();
  /* Assets are addressed relative to the site root (BASE); when the scripts are not
   * loaded from an http(s) URL, BASE is empty and addresses stay relative to the page. */
  function asset(p) { return /^(https?:|data:|blob:)/.test(p) ? p : BASE + p; }
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ------------------------------------------------------------------ utils */
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function h(html) { var t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstChild; }
  function num(v, d) { return v == null ? "–" : (typeof v === "number" ? v.toFixed(d == null ? 2 : d) : esc(v)); }
  function stemColor(s) { return (STEMS[s] || {}).color || "#999"; }
  function stemLabel(s) { return (STEMS[s] || {}).label || s; }
  function logoBars(cls, hs) {
    return '<span class="' + cls + '" aria-hidden="true">' + SLOT_ORDER.map(function (s, i) {
      return '<i style="background:' + stemColor(s) + ";height:" + hs[i] + "%;animation-delay:" + (i * 0.12).toFixed(2) + 's"></i>';
    }).join("") + "</span>";
  }
  var LOGO_H = [38, 50, 66, 82, 92, 84, 64, 50, 40, 48, 66, 80];
  function svgEl(tag, attrs, parent) {
    var e = document.createElementNS(SVGNS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function onVisible(el, fn) {
    if (!("IntersectionObserver" in window)) { fn(); return; }
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { io.disconnect(); fn(); } }); }, { threshold: 0.1 });
    io.observe(el);
  }

  /* ------------------------------------------------------------------ theme */
  (function theme() {
    var d = document.documentElement;
    var v = "";
    try { v = getComputedStyle(d).getPropertyValue("--color-text-primary"); } catch (e) {}
    if (!v || !v.trim()) {
      d.classList.add("df-standalone");
      var saved = null;
      try { saved = localStorage.getItem("df-mode"); } catch (e) {}
      var dark = saved ? saved === "dark" : (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
      d.setAttribute("data-df-mode", dark ? "dark" : "light");
    }
  })();

  /* ------------------------------------------------------------------ analytics */
  /* Google Analytics 4, only when an ID is configured and only on the listed hosts.
   * Hash routes are sent as page views, and the page's main interactions as events. */
  var Track = (function () {
    var cfg = C.site.analytics || {}, on = false;
    try {
      var host = location.hostname || "";
      on = !!cfg.gaId && /^https?:$/.test(location.protocol) &&
        (cfg.hosts || []).some(function (h) { return host === h || host.slice(-h.length - 1) === "." + h; });
    } catch (e) { on = false; }
    if (on) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag("js", new Date());
      window.gtag("config", cfg.gaId, { send_page_view: false, anonymize_ip: true });
      var sc = document.createElement("script");
      sc.async = true; sc.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(cfg.gaId);
      document.head.appendChild(sc);
    }
    return {
      page: function (id, title) { if (on) window.gtag("event", "page_view", { page_title: title, page_location: location.href.split("#")[0] + "#/" + (id === "home" ? "" : id), page_path: "/" + id }); },
      event: function (name, params) { if (on) window.gtag("event", name, params || {}); }
    };
  })();

  /* ------------------------------------------------------------------ shell */
  var PAGES = [
    { id: "home", path: "", label: C.site.brand, render: renderHome },
    { id: "method", path: "method", label: "Method", render: renderMethod },
    { id: "results", path: "results", label: "Results", render: renderResults },
    { id: "examples", path: "examples", label: "Examples", render: renderExamples }
  ];

  function shell() {
    var app = document.getElementById("df-app");
    app.innerHTML =
      '<header class="df-topbar" id="df-topbar"><div class="df-container df-topbar-inner">' +
      '<a class="df-brand" href="#/" data-page="home">' + logoBars("df-logo", LOGO_H) + "<span>" + esc(C.site.brand) + "</span></a>" +
      '<nav class="df-nav" aria-label="Sections">' +
      PAGES.slice(1).map(function (p) { return '<a class="df-nav-link" href="#/' + p.path + '" data-page="' + p.id + '">' + esc(p.label) + "</a>"; }).join("") +
      '<button class="df-mode" id="df-mode" type="button" aria-label="Toggle dark mode" title="Light / dark">' +
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg></button>' +
      "</nav></div></header>" +
      '<main class="df-main" id="df-main" tabindex="-1"></main>' +
      '<footer class="df-footer"><div class="df-container df-footer-inner"><span>' + esc(C.site.footer) + "</span>" +
      '<span class="df-legal">' + (C.site.legal || []).filter(function (l) { var a = C.site.analytics || {}; return !l.ifAnalytics || !!(a.gaId || a.gtmId); }).map(function (l) { return '<a href="' + esc(l.href) + '" target="_blank" rel="noopener">' + esc(l.label) + "</a>"; }).join("") + "</span></div></footer>";
    window.addEventListener("scroll", function () {
      document.getElementById("df-topbar").classList.toggle("is-scrolled", window.scrollY > 4);
    }, { passive: true });
    document.getElementById("df-mode").addEventListener("click", function () {
      var d = document.documentElement, m = d.getAttribute("data-df-mode") === "dark" ? "light" : "dark";
      d.setAttribute("data-df-mode", m);
      try { localStorage.setItem("df-mode", m); } catch (e) {}
    });
  }

  var cleanup = [];
  /* Tabs switch in-page: links are intercepted and the URL hash is updated only when
   * the browser allows it (it may not inside a sandboxed frame). */
  var suppressHash = false;
  function hashPath() { try { return (location.hash || "#/").replace(/^#\/?/, "").split(/[?#]/)[0]; } catch (e) { return ""; } }
  function navigate(path) {
    try { if (hashPath() !== path) history.replaceState(null, "", "#/" + path); } catch (e) {
      try { if (hashPath() !== path) { suppressHash = true; location.hash = "#/" + path; } } catch (e2) {}
    }
    route(path);
  }
  document.addEventListener("click", function (ev) {
    var a = ev.target.closest && ev.target.closest('a[href^="#/"]');
    if (!a || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button) return;
    ev.preventDefault();
    navigate(a.getAttribute("href").replace(/^#\/?/, ""));
  });
  window.addEventListener("popstate", function () { route(hashPath()); });
  function route(forced) {
    var path = typeof forced === "string" ? forced : hashPath();
    var page = PAGES.filter(function (p) { return p.path === path; })[0] || PAGES[0];
    cleanup.forEach(function (fn) { try { fn(); } catch (e) {} });
    cleanup = [];
    Player.stop();
    document.querySelectorAll("[data-page]").forEach(function (a) {
      if (a.getAttribute("data-page") === page.id) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    var main = document.getElementById("df-main");
    main.innerHTML = "";
    page.render(main);
    document.title = page.id === "home" ? C.site.title : page.label + " · " + C.site.brand;
    Track.page(page.id, document.title);
    window.scrollTo(0, 0);
  }

  /* ------------------------------------------------------------------ home */
  function renderHome(main) {
    var s = C.site, hm = C.home;
    var links = s.links.map(function (l) {
      if (l.action === "cite") return '<button class="df-pill" type="button" data-act="cite">' + esc(l.label) + "</button>";
      if (!l.href) return '<span class="df-pill is-soon" title="' + esc(l.label) + " " + esc(l.soon || "soon") + '"><span class="df-pill-stack">' + esc(l.label) + "<small>" + esc(l.soon || "soon") + "</small></span></span>";
      return '<a class="df-pill" href="' + esc(l.href) + '">' + esc(l.label) + "</a>";
    }).join("");
    var affs = s.affiliations || [];
    main.innerHTML =
      '<div class="df-container">' +
      '<section class="df-hero">' + logoBars("df-hero-logo", LOGO_H) +
      '<h1 class="df-hero-title">' + esc(s.title) + "</h1>" +
      '<p class="df-hero-authors">' + s.authors.map(function (a) { return "<span>" + esc(a.name) + (a.affil && a.affil.length ? "<sup>" + a.affil.join(",") + "</sup>" : "") + "</span>"; }).join("") + "</p>" +
      (affs.length ? '<p class="df-hero-affils">' + affs.map(function (x, i) { return "<span><sup>" + (i + 1) + "</sup>" + esc(x) + "</span>"; }).join("") + "</p>" : "") +
      '<div class="df-actions">' + links + "</div>" +
      "</section>" +
      '<section class="df-abstract"><h2 class="df-label">Abstract</h2>' +
      '<div class="df-abstract-text">' + hm.abstract.map(function (p) { return "<p>" + esc(p) + "</p>"; }).join("") + "</div></section>" +
      '<section class="df-explainer">' +
      '<div class="df-video-stage" id="df-stage"><img src="' + esc(asset(hm.explainer.poster)) + '" alt="" class="df-video-poster">' +
      '<button class="df-video-play" type="button" id="df-play"><svg width="14" height="14" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 1 L9 5 L2 9 z" fill="currentColor"/></svg>' + esc(hm.explainer.button) + "</button></div></section>" +
      '<section class="df-explainer" id="df-cite"><h2 class="df-label">Citation</h2>' + 
      '<div class="df-bibtex"><button class="df-copy" type="button" id="df-copy-bib">Copy</button><pre id="df-bib">' + esc(s.bibtex) + "</pre></div></section>" +
      "</div>";
    document.getElementById("df-copy-bib").addEventListener("click", function (ev) { Track.event("bibtex_copy"); copyText(document.getElementById("df-bib"), ev.currentTarget); });
    main.querySelectorAll("a.df-pill").forEach(function (a) { a.addEventListener("click", function () { Track.event("link_click", { link: a.textContent.trim() }); }); });
    main.querySelector('[data-act="cite"]').addEventListener("click", function () {
      Track.event("cite_click");
      document.getElementById("df-cite").scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    });
    document.getElementById("df-play").addEventListener("click", function () {
      Track.event("overview_video_play");
      var stage = document.getElementById("df-stage");
      stage.innerHTML = '<video controls playsinline autoplay src="' + esc(asset(hm.explainer.src)) + '" poster="' + esc(asset(hm.explainer.poster)) + '"></video>';
      var v = stage.querySelector("video");
      var p = v.play(); if (p && p.catch) p.catch(function () {});
      cleanup.push(function () { v.pause(); });
    });
  }
  function copyText(node, btn) {
    var r = document.createRange(); r.selectNodeContents(node);
    var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
    var ok = false; try { ok = document.execCommand("copy"); } catch (e) {}
    sel.removeAllRanges();
    btn.textContent = ok ? "Copied" : "Select + copy";
    setTimeout(function () { btn.textContent = "Copy"; }, 1600);
  }

  /* ------------------------------------------------------------------ method */
  function renderMethod(main) {
    var m = C.method, A = m.accordion;
    function sub(title, lede, body) {
      return '<div class="df-sub"><h3 class="df-sub-title">' + esc(title) + "</h3>" + (lede ? '<p class="df-block-lede">' + lede + "</p>" : "") + body + "</div>";
    }
    function acc(id, n, title, summary, body) {
      return '<details class="df-acc" id="acc-' + id + '"><summary class="df-acc-head">' +
        '<span class="df-acc-n">' + n + '</span><span class="df-acc-titles"><span class="df-acc-title">' + esc(title) + '</span><span class="df-acc-sum">' + esc(summary) + "</span></span>" +
        '<span class="df-acc-chev" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M6 9l6 6 6-6"/></svg></span></summary>' +
        '<div class="df-acc-body">' + body + "</div></details>";
    }
    var motivation =
      '<p class="df-block-lede">' + esc(m.motivation.lede) + "</p>" +
      '<div id="fig-data" class="df-fig-host"></div><div id="fig-hyp" class="df-fig-host"></div>' +
      '<p class="df-note">' + esc(m.motivation.outcome) + ' <a href="#/results">See the results →</a></p>';
    var model =
      '<p class="df-block-lede">' + esc(m.lede) + "</p>" +
      sub("One separation, step by step", "Follow a mixture through the network. Play the animation, or click a bar to jump to a step.", '<div id="fig-sep" class="df-fig-host"></div>') +
      sub("What changes", "", '<div class="df-grid df-grid-3 df-features">' + m.features.map(function (f, i) {
        return '<div class="df-card df-feature" tabindex="0"><div class="df-dot" style="background:' + stemColor(SLOT_ORDER[(i * 2) % 12]) + '"></div><h3>' + esc(f.title) + "</h3><p>" + esc(f.text) + "</p></div>";
      }).join("") + "</div>") +
      sub("Joint attention across stems", "Every De-Mix and Fusion layer is a joint-attention block: per-stream weights, one shared attention.", '<div id="fig-joint" class="df-fig-host"></div>') +
      sub("Along time, then along frequency", "Each De-Mix block runs time attention, then frequency attention, then a feed-forward, jointly over all twelve streams.", '<div id="fig-tf" class="df-fig-host"></div>') +
      sub("FIS-RoPE", "Two positions per token keep the streams distinct and in sync.", '<div id="fig-rope" class="df-fig-host"></div>');
    var training =
      '<p class="df-block-lede">' + esc(m.training.text) + "</p>" +
      '<div id="fig-anchor" class="df-fig-host"></div>' +
      '<div class="df-objective"><h3 class="df-obj-title">' + esc(m.training.objectiveTitle) + '</h3>' +
      '<p class="df-obj-lede">' + m.training.objectiveLede + "</p>" +
      m.training.losses.map(function (l, i) {
        return '<div class="df-loss"><div class="df-loss-head"><span class="df-loss-n">' + (i + 1) + '</span><span class="df-loss-name">' + esc(l.name) + '</span><span class="df-loss-tag">' + esc(l.tag) + "</span></div>" +
          '<div class="df-math df-math-main">' + l.eq + "</div>" +
          (l.parts ? '<div class="df-math-parts">' + l.parts.map(function (p) { return '<div class="df-math">' + p + "</div>"; }).join("") + "</div>" : "") +
          '<p class="df-loss-text">' + l.text + "</p></div>";
      }).join("") +
      '<div class="df-loss df-loss-total"><div class="df-loss-head"><span class="df-loss-name">Overall</span></div>' +
      '<div class="df-math df-math-main">' + m.training.overall + '</div><p class="df-loss-text">' + esc(m.training.overallText) + "</p></div></div>";
    main.innerHTML =
      '<div class="df-container">' +
      '<header class="df-page-head"><div class="df-eyebrow">Method</div><h1 class="df-page-title">Separate once, in the latent</h1>' +
      '<p class="df-page-lede">' + esc(A.lede) + "</p></header>" +
      '<section class="df-section df-accs"><div class="df-acc-tools"><button class="df-btn" type="button" id="acc-all">Expand all</button></div>' +
      acc("motivation", 1, "Motivation", A.motivation, motivation) +
      acc("model", 2, "Model", A.model, model) +
      acc("training", 3, "Training", A.training, training) +
      "</section></div>";
    var figs = [["fig-data", FIG_DATA], ["fig-hyp", FIG_HYP], ["fig-sep", FIG_SEPARATION], ["fig-joint", FIG_JOINT], ["fig-tf", FIG_TF], ["fig-rope", FIG_ROPE], ["fig-anchor", FIG_ANCHOR]];
    figs.forEach(function (f) { mountFigure(document.getElementById(f[0]), f[1]); });
    var accs = [].slice.call(main.querySelectorAll(".df-acc"));
    var allBtn = document.getElementById("acc-all");
    function syncAll() { allBtn.textContent = accs.every(function (d) { return d.open; }) ? "Collapse all" : "Expand all"; }
    accs.forEach(function (d) {
      d.addEventListener("toggle", function () {
        if (d.open) Track.event("method_section_open", { section: d.id.replace("acc-", "") });
        d.querySelectorAll(".df-fig").forEach(function (c) {
          if (d.open) { if (c._seen && c._play && !reduceMotion) c._play(); }
          else if (c._stop) c._stop();
        });
        syncAll();
      });
    });
    allBtn.addEventListener("click", function () {
      var open = !accs.every(function (d) { return d.open; });
      accs.forEach(function (d) { d.open = open; });
    });
  }

  /* Stepped figure player, same interaction model as the reference site:
   * progress bars per step, play/pause, prev/next, captions in serif. */
  function mountFigure(host, fig) {
    var card = h('<div class="df-card df-fig"><div class="df-fig-top"><div class="df-fig-title">' + esc(fig.title) + "</div>" +
      '<div class="df-fig-ctrls"><button class="df-btn is-icon" data-a="prev" aria-label="Previous step">&#8249;</button>' +
      '<button class="df-btn" data-a="play" aria-label="Play">Play</button>' +
      '<button class="df-btn is-icon" data-a="next" aria-label="Next step">&#8250;</button></div></div>' +
      '<div class="df-fig-view"></div><div class="df-fig-bars"></div><div class="df-fig-cap" aria-live="polite"></div></div>');
    host.appendChild(card);
    var view = card.querySelector(".df-fig-view");
    var svg = svgEl("svg", { viewBox: fig.viewBox, role: "img", "aria-label": fig.title });
    view.appendChild(svg);
    var api = fig.build(svg);
    var n = fig.steps.length, step = 0, playing = false, timer = null, t0 = 0, raf = null;
    var bars = card.querySelector(".df-fig-bars");
    fig.steps.forEach(function (s, i) {
      var b = h('<button class="df-fig-bar" aria-label="Step ' + (i + 1) + '"><i><b></b></i></button>');
      b.addEventListener("click", function () { go(i); stop(); });
      bars.appendChild(b);
    });
    var cap = card.querySelector(".df-fig-cap");
    var playBtn = card.querySelector('[data-a="play"]');
    function paint() {
      [].forEach.call(bars.children, function (b, i) {
        b.classList.toggle("is-done", i < step);
        b.classList.toggle("is-current", i === step);
        if (i !== step) b.querySelector("b").style.width = i < step ? "100%" : "0";
      });
      var s = fig.steps[step];
      cap.innerHTML = '<p><span class="n">' + (step + 1) + "/" + n + '</span><span class="k">' + esc(s.k) + "</span> " + esc(s.t) + "</p>";
    }
    function go(i) {
      step = (i + n) % n;
      applyStep(svg, step);
      if (api && api.step) api.step(step);
      paint();
      t0 = performance.now();
    }
    function tick() {
      if (!playing) return;
      var dur = (fig.steps[step].d || 3200);
      var p = Math.min(1, (performance.now() - t0) / dur);
      var b = bars.children[step]; if (b) b.querySelector("b").style.width = (p * 100).toFixed(1) + "%";
      if (p >= 1) { go(step + 1 < n ? step + 1 : 0); }
      raf = requestAnimationFrame(tick);
    }
    function play() { playing = true; playBtn.textContent = "Pause"; t0 = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); }
    function stop() { playing = false; playBtn.textContent = "Play"; cancelAnimationFrame(raf); }
    playBtn.addEventListener("click", function () { if (!playing) Track.event("figure_play", { figure: fig.title }); playing ? stop() : play(); });
    card.querySelector('[data-a="prev"]').addEventListener("click", function () { stop(); go(step - 1); });
    card.querySelector('[data-a="next"]').addEventListener("click", function () { stop(); go(step + 1); });
    go(0);
    card._play = play; card._stop = stop;
    if (!reduceMotion) onVisible(card, function () { card._seen = true; play(); });
    cleanup.push(stop);
  }
  /* Generic step visibility: data-show="k" (visible from step k), data-hide="k" (hidden from step k),
   * data-focus="a,b" (full opacity at those steps, dimmed otherwise once shown). */
  function applyStep(svg, s) {
    svg.querySelectorAll("[data-show],[data-focus],[data-hide]").forEach(function (e) {
      var show = e.hasAttribute("data-show") ? +e.getAttribute("data-show") : 0;
      var hide = e.hasAttribute("data-hide") ? +e.getAttribute("data-hide") : 99;
      var vis = s >= show && s < hide;
      var op = vis ? 1 : 0;
      if (vis && e.hasAttribute("data-focus")) {
        var f = e.getAttribute("data-focus").split(",").map(Number);
        op = f.indexOf(s) >= 0 ? 1 : (+e.getAttribute("data-dim") || 0.28);
      }
      e.style.opacity = op;
      e.classList.add("fade");
    });
  }
  /* ---- Method figures: redrawn from the explainer video's slides (same layout, palette and highlights). */
  var V = {
    bg: "#f9f7f3", ink: "#23221f", ink2: "#7a776f",
    nFill: "#d6d2ca", nStroke: "#bdb8ae",            // neutral encoder / decoder
    sFill: "#dcd8d0", sStroke: "#9d988f",            // complex STFT / iSTFT
    fFill: "#ead9cf", fStroke: "#dcc3b4",            // neutral fusion
    tFill: "#a8dbca", tStroke: "#52bba6",            // active (teal)
    dFill: "#a4beb6", dStroke: "#467e75",            // done / zoomed-out
    gray: "#6e6c68", teal: "#52bba6", dark: "#497e76", red: "#c0402f"
  };
  function mix(a, b, t) {
    var p = function (h) { return [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)]; };
    var x = p(a), y = p(b);
    return "#" + x.map(function (v, i) { return ("0" + Math.round(v * t + y[i] * (1 - t)).toString(16)).slice(-2); }).join("");
  }
  function T(g, x, y, txt, size, opts) {
    opts = opts || {};
    var a = { x: x, y: y, "font-size": size || 12, "text-anchor": opts.anchor || "middle", fill: opts.fill || V.ink };
    if (opts.weight) a["font-weight"] = opts.weight;
    var t = svgEl("text", a, g); t.textContent = txt; return t;
  }
  function R(g, x, y, w, h, fill, stroke, rx, sw) {
    var r = svgEl("rect", { x: x, y: y, width: w, height: h, rx: rx == null ? 7 : rx, fill: fill, stroke: stroke || "none", "stroke-width": sw || 1.5 }, g);
    r.style.transition = "fill .5s ease, stroke .5s ease, opacity .5s ease";
    return r;
  }
  function vdefs(svg) {
    var d = svgEl("defs", {}, svg);
    [["gray", V.gray], ["teal", V.teal], ["dark", V.dark]].forEach(function (m) {
      var mk = svgEl("marker", { id: "df-m-" + m[0], viewBox: "0 0 10 10", refX: 8.5, refY: 5, markerWidth: 6, markerHeight: 6, orient: "auto-start-reverse" }, d);
      svgEl("path", { d: "M0,0 L10,5 L0,10 z", fill: m[1] }, mk);
    });
    return d;
  }
  /* An arrow whose colour and draw-in animate when it becomes active. */
  function A(g, d, dashed) {
    var p = svgEl("path", { d: d, fill: "none", stroke: V.gray, "stroke-width": 1.4, "marker-end": "url(#df-m-gray)", pathLength: 1 }, g);
    p._dashed = !!dashed;
    p.style.transition = "stroke .4s ease, opacity .4s ease, stroke-dashoffset .9s ease";
    if (dashed) p.setAttribute("stroke-dasharray", "0.018 0.012");
    return p;
  }
  function setA(p, kind, op, draw) {
    var col = kind === "teal" ? V.teal : kind === "dark" ? V.dark : V.gray;
    var marker = "url(#df-m-" + (kind || "gray") + ")";
    p.setAttribute("stroke", col);
    p.setAttribute("stroke-width", kind === "teal" ? 2.6 : kind === "dark" ? 2 : 1.4);
    p.style.opacity = op == null ? 1 : op;
    if (p._dashed) { p.setAttribute("marker-end", marker); return; }
    clearTimeout(p._t);
    if (draw) {
      /* draw the line in first; the arrowhead appears only once the line reaches it */
      p.removeAttribute("marker-end");
      p.style.transition = "none"; p.setAttribute("stroke-dasharray", "1"); p.setAttribute("stroke-dashoffset", "1");
      void p.getBoundingClientRect();
      p.style.transition = "stroke .4s ease, opacity .4s ease, stroke-dashoffset 1.1s ease";
      p.setAttribute("stroke-dashoffset", "0");
      p._t = setTimeout(function () { p.setAttribute("marker-end", marker); p.removeAttribute("stroke-dasharray"); p.removeAttribute("stroke-dashoffset"); }, 1100);
    } else if (!p._drawing) {
      p.setAttribute("marker-end", marker); p.removeAttribute("stroke-dasharray"); p.removeAttribute("stroke-dashoffset");
    }
  }
  function bars(g, x0, x1, yc, n, hMax, fill, seed) {
    var out = [], r = seed || 7, step = (x1 - x0) / n;
    for (var i = 0; i < n; i++) {
      r = (r * 9301 + 49297) % 233280;
      var h = hMax * (0.35 + 0.65 * (r / 233280)) * (0.6 + 0.4 * Math.abs(Math.sin(i * 0.9)));
      out.push(R(g, x0 + i * step, yc - h / 2, step * 0.55, h, fill, null, 1.5));
    }
    return out;
  }
  function vis(el, on, op) { el.style.opacity = on ? (op == null ? 1 : op) : 0; }

  /* Figure 1: a single separation pass (the U-Net slide of the explainer). */
  var VID_SLOTS = SLOT_ORDER; // drums bass vocals piano ac.gtr e.gtr / wind p.prc keys sitar sfx strings
  var FIG_SEPARATION = {
    title: "A single separation pass",
    viewBox: "0 0 720 560",
    steps: [
      { k: "U-Net-like.", t: "Encoder blocks, a separation module at the bottleneck (De-Mix), and Fusion modules on the skip connections.", d: 6400 },
      { k: "Encode.", t: "The music mixture is turned into a complex spectrogram, which the encoder compresses down to the bottleneck.", d: 6800 },
      { k: "De-Mix.", t: "De-Mix expands it into twelve stem streams. Each of its blocks runs time attention → frequency attention → feed-forward, jointly over all streams, and together they emit twelve separate latents.", d: 9200 },
      { k: "Follow one stem.", t: "Follow one of them up the shared decoder. At every level, a Fusion module (just time attention → feed-forward) attends jointly over the stream and the encoder skip…", d: 7600 },
      { k: "Up the decoder.", t: "…and passes the result to the next decoder block.", d: 6000 },
      { k: "Up the decoder.", t: "The same shared decoder serves every stem; only the stream differs.", d: 6000 },
      { k: "Per-stem output.", t: "For a finer, stem-tailored reconstruction, a lightweight per-stem affine output layer learns its own weighting of the decoded latent, and an inverse STFT turns the stem back into audio.", d: 8800 },
      { k: "Twelve stems, one pass.", t: "Zoom out: a single pass takes the mixture to all twelve stems.", d: 8000 }
    ],
    build: function (svg) {
      vdefs(svg);
      var defsEl = svg.querySelector("defs");
      var grad = svgEl("linearGradient", { id: "df-rain", x1: 0, x2: 1, y1: 1, y2: 0 }, defsEl);
      VID_SLOTS.forEach(function (s, i) { svgEl("stop", { offset: (i / 11).toFixed(3), "stop-color": stemColor(s) }, grad); });
      var g = svgEl("g", {}, svg);
      var Y = [153, 253, 353], E = {};
      // mixture
      E.mixLabel = T(g, 120, 50, "Music Mixture", 12.5, { fill: V.ink2 });
      E.mixDash = svgEl("line", { x1: 62, y1: 72, x2: 178, y2: 72, stroke: "#a9a59d", "stroke-width": 1.5, "stroke-dasharray": "4 4" }, g);
      E.mixBars = svgEl("g", {}, g); bars(E.mixBars, 62, 180, 72, 22, 20, "#3a3935", 11);
      // complex STFT and encoders
      E.stft = { g: svgEl("g", {}, g) };
      E.stft.r = R(E.stft.g, 67, 94, 106, 30, V.sFill, V.sStroke, 6); T(E.stft.g, 120, 114, "Complex STFT", 12.5, { weight: 700 });
      E.aStft = A(g, "M120,124 L120,150");
      E.enc = Y.map(function (y, i) { var o = { g: svgEl("g", {}, g) }; o.r = R(o.g, 47, y, 146, 42, V.nFill, V.nStroke); T(o.g, 120, y + 26, "Encoder " + (i + 1), 14, { weight: 700 }); return o; });
      E.aEnc = [A(g, "M120,195 L120,250"), A(g, "M120,295 L120,350")];
      E.skip = Y.map(function (y) { return A(g, "M193," + (y + 21) + " L297," + (y + 21), true); });
      E.skipT = Y.map(function (y) { return T(g, 246, y + 13, "skip", 10.5, { fill: V.ink2 }); });
      E.fus = Y.map(function (y) { var o = { g: svgEl("g", {}, g) }; o.r = R(o.g, 300, y, 120, 42, V.fFill, V.fStroke); T(o.g, 360, y + 18, "Fusion", 13.5); T(o.g, 360, y + 33, "time attn → FF", 10.5); return o; });
      E.aFD = Y.map(function (y) { return A(g, "M420," + (y + 21) + " L477," + (y + 21)); });
      E.dec = Y.map(function (y, i) { var o = { g: svgEl("g", {}, g) }; o.r = R(o.g, 480, y, 146, 42, V.nFill, V.nStroke); T(o.g, 553, y + 26, "Decoder " + (i + 1), 14, { weight: 700 }); return o; });
      E.aUp = [A(g, "M553," + Y[1] + " L362," + (Y[0] + 44)), A(g, "M553," + Y[2] + " L362," + (Y[1] + 44))];
      E.aEncDm = A(g, "M120,395 L226,446");
      // De-Mix
      E.dm = { g: svgEl("g", {}, g) };
      E.dm.r = R(E.dm.g, 200, 447, 213, 66, V.nFill, "#3b3a36", 10, 1.6);
      E.dm.rain = R(E.dm.g, 200, 447, 213, 66, "url(#df-rain)", "#3b3a36", 10, 1.6);
      R(E.dm.g, 262, 454, 88, 22, "#f6f4ef", "#d8d3c9", 11, 1); T(E.dm.g, 306, 470, "De-Mix", 14, { weight: 750 });
      E.pills = [["Time attn", 209], ["Freq attn", 276], ["FF", 343]].map(function (p) {
        var o = { g: svgEl("g", {}, E.dm.g) }; o.r = R(o.g, p[1], 484, 62, 22, "#f3f1ec", "#c9c4b9", 6, 1.2); T(o.g, p[1] + 31, 499, p[0], 11, { weight: 700 }); return o;
      });
      E.aDmT = A(g, "M413,480 L446,480");
      // twelve stem tiles (2 x 6, as in the video)
      E.tiles = VID_SLOTS.map(function (s, i) {
        var r = R(g, 453 + 36 * (i % 6), 450 + 34 * Math.floor(i / 6), 27, 27, stemColor(s), "none", 5, 2.5);
        r.style.transitionDelay = (i * 40) + "ms"; return r;
      });
      var SEL = 5; // electric guitar, the stem the video follows
      E.aUp3 = A(g, "M640,449 L382," + (Y[2] + 44));
      // affine per stem, iSTFT, stems
      E.aAff = A(g, "M626,174 L640,174");
      E.aff = svgEl("g", {}, g);
      R(E.aff, 644, 158, 28, 28, stemColor("drums"), null, 4); R(E.aff, 649, 163, 28, 28, stemColor("piano"), null, 4);
      E.affTop = R(E.aff, 654, 168, 28, 28, stemColor("e_guitar"), "#1d1c1a", 4, 2);
      T(E.aff, 663, 212, "affine", 11, { fill: V.ink2 }); T(E.aff, 663, 224, "per stem", 11, { fill: V.ink2 });
      E.aAI = A(g, "M663,156 L663,129");
      E.ist = { g: svgEl("g", {}, g) }; E.ist.r = R(E.ist.g, 637, 103, 53, 24, V.sFill, V.sStroke, 5); T(E.ist.g, 663, 120, "iSTFT", 12.5, { weight: 700 });
      E.aIS = A(g, "M663,103 L663,86");
      E.stemsT = T(g, 663, 78, "stems", 11, { fill: V.ink2 });
      E.outBars = svgEl("g", {}, g); bars(E.outBars, 628, 700, 50, 14, 22, V.teal, 5);
      E.outTiles = svgEl("g", {}, g);
      VID_SLOTS.forEach(function (s, i) { R(E.outTiles, 618 + 15 * (i % 6), 30 + 15 * Math.floor(i / 6), 11, 11, stemColor(s), null, 2.5); });
      E.weight = svgEl("g", {}, g); R(E.weight, 474, 202, 152, 18, "#f1e6dd", null, 4); T(E.weight, 550, 215, "per-stem weighting", 9.5, { fill: "#b4543a" });

      function box(o, st, op) {
        var f = st === "teal" ? [V.tFill, V.tStroke] : st === "dark" ? [V.dFill, V.dStroke] : st === "fus" ? [V.fFill, V.fStroke] : st === "stft" ? [V.sFill, V.sStroke] : [V.nFill, V.nStroke];
        o.r.setAttribute("fill", f[0]); o.r.setAttribute("stroke", f[1]); o.g.style.opacity = op == null ? 1 : op;
        o.g.style.transition = "opacity .5s ease";
      }
      var prev = -1;
      return {
        step: function (s) {
          var fresh = function (k) { return s !== prev && s === k; };
          var FADE = 0.38;
          // mixture
          vis(E.mixDash, s === 0); vis(E.mixBars, s >= 1);
          E.mixLabel.style.opacity = 1;
          // encoder side
          var encSt = s === 1 ? "dark" : s === 7 ? "dark" : null;
          var encOp = s === 0 || s === 1 || s === 7 ? 1 : FADE;
          box(E.stft, "stft", encOp);
          E.enc.forEach(function (o) { box(o, encSt, encOp); });
          [E.aStft].concat(E.aEnc).forEach(function (a) { setA(a, encSt ? "dark" : "gray", encOp, fresh(1)); });
          setA(E.aEncDm, encSt ? "dark" : "gray", s <= 2 || s === 7 ? 1 : FADE, fresh(1));
          // De-Mix
          var dmOn = s === 2 || s === 7;
          E.dm.g.style.opacity = s === 0 || s === 2 || s === 7 ? 1 : FADE; E.dm.g.style.transition = "opacity .5s ease";
          E.dm.rain.style.opacity = s >= 2 ? (dmOn ? 0.9 : 0.6) : 0;
          E.pills.forEach(function (p, i) {
            p.r.setAttribute("stroke", "#c9c4b9"); p.r.setAttribute("stroke-width", 1.2);
            if (s === 2) setTimeout(function () { if (prev === 2) { E.pills.forEach(function (q) { q.r.setAttribute("stroke", "#c9c4b9"); q.r.setAttribute("stroke-width", 1.2); }); p.r.setAttribute("stroke", V.red); p.r.setAttribute("stroke-width", 2.2); } }, 500 + i * 1100);
          });
          setA(E.aDmT, s === 7 ? "dark" : "gray", s >= 2 ? (s === 2 || s === 7 ? 1 : FADE) : 0);
          // tiles
          E.tiles.forEach(function (t, i) {
            var on = s >= 2;
            var op = !on ? 0 : (s >= 3 && s <= 6 && i !== SEL ? 0.32 : 1);
            t.style.opacity = op;
            t.setAttribute("stroke", s >= 3 && i === SEL ? "#1d1c1a" : "none");
          });
          // decoder path, level by level
          var lvl = s >= 3 && s <= 6 ? Math.min(3, s - 2) : 0;   // 1: level 3, 2: level 2, 3: level 1
          [2, 1, 0].forEach(function (L, k) {
            var active = lvl > k, done = s === 7;
            var st = done ? "dark" : active ? "teal" : null;
            box(E.fus[L], st || "fus", s === 0 || active || done ? 1 : FADE);
            box(E.dec[L], st, s === 0 || active || done ? 1 : FADE);
            setA(E.skip[L], done ? "dark" : active ? "teal" : "gray", s === 0 || active || done ? 1 : FADE);
            E.skipT[L].style.opacity = s === 0 || active || done ? 1 : FADE;
            setA(E.aFD[L], done ? "dark" : active ? "teal" : "gray", s === 0 || active || done ? 1 : FADE, active && fresh(k + 3));
          });
          setA(E.aUp3, s === 7 ? "dark" : lvl >= 1 ? "teal" : "gray", s < 2 ? 0 : (lvl >= 1 || s === 7 ? 1 : FADE), fresh(3));
          setA(E.aUp[1], s === 7 ? "dark" : lvl >= 2 ? "teal" : "gray", s === 0 || lvl >= 2 || s === 7 ? 1 : FADE, fresh(4));
          setA(E.aUp[0], s === 7 ? "dark" : lvl >= 3 ? "teal" : "gray", s === 0 || lvl >= 3 || s === 7 ? 1 : FADE, fresh(5));
          // output
          var outOn = s === 6 || s === 7;
          setA(E.aAff, s === 7 ? "dark" : s === 6 ? "teal" : "gray", s === 0 || outOn ? 1 : FADE, fresh(6));
          E.aff.style.opacity = s === 0 || outOn ? 1 : FADE; E.aff.style.transition = "opacity .5s ease";
          E.affTop.setAttribute("fill", s === 7 ? "#3e8179" : stemColor("e_guitar"));
          setA(E.aAI, s === 7 ? "dark" : s === 6 ? "teal" : "gray", s === 0 || outOn ? 1 : FADE, fresh(6));
          box(E.ist, s === 6 ? "teal" : s === 7 ? "dark" : "stft", s === 0 || outOn ? 1 : FADE);
          setA(E.aIS, s === 7 ? "dark" : s === 6 ? "teal" : "gray", s === 0 || outOn ? 1 : FADE, fresh(6));
          E.stemsT.style.opacity = s === 0 || outOn ? 1 : FADE;
          vis(E.outBars, s === 6); vis(E.outTiles, s === 7); vis(E.weight, s === 6);
          prev = s;
        }
      };
    }
  };

  /* Figure 2: the joint-attention block slide. */
  var JSTREAMS = ["bass", "vocals", "e_guitar", "strings"];
  var JLABEL = { bass: "bass", vocals: "vox", e_guitar: "e.gtr", strings: "strings" };
  var FIG_JOINT = {
    title: "Joint attention block",
    viewBox: "0 0 720 380",
    steps: [
      { k: "Several streams.", t: "A joint-attention block attends over several stem streams at once while keeping them distinct.", d: 2800 },
      { k: "Own weights per stream.", t: "Each stream keeps its own LayerNorm, QKV projection and MLP.", d: 3200 },
      { k: "One shared attention.", t: "The tokens of all streams are concatenated, a single self-attention with FIS-RoPE runs over the whole sequence, and the result is split back to the streams.", d: 4200 }
    ],
    build: function (svg) {
      vdefs(svg);
      var g = svgEl("g", {}, svg);
      var CX = [120, 240, 480, 600];
      var cols = JSTREAMS.map(function (s, i) {
        var c = stemColor(s), cx = CX[i], o = { s: s, c: c, boxes: [] };
        T(g, cx, 34, "stream · " + JLABEL[s], 11, { fill: c });
        [["LayerNorm", 44], ["QKV proj.", 82]].forEach(function (b) { o.boxes.push(R(g, cx - 46, b[1], 92, 24, mix(c, V.bg, 0.25), mix(c, V.bg, 0.45), 5, 1.2)); T(g, cx, b[1] + 16, b[0], 11.5, { weight: 700 }); });
        svgEl("line", { x1: cx, y1: 68, x2: cx, y2: 81, stroke: V.gray, "stroke-width": 1 }, g);
        o.mlp = R(g, cx - 46, 262, 92, 24, mix(c, V.bg, 0.25), mix(c, V.bg, 0.45), 5, 1.2); T(g, cx, 278, "MLP", 11.5, { weight: 700 });
        T(g, cx, 304, "out · " + JLABEL[s], 10.5, { fill: mix(c, V.bg, 0.8) });
        return o;
      });
      T(g, 360, 98, "… 12 streams …", 10.5, { fill: V.ink2 });
      var shared = R(g, 70, 140, 580, 82, "#f1eee6", "#c9c4b9", 8, 1.4);
      T(g, 360, 160, "concatenate tokens  →  one shared self-attention (FIS-RoPE)  →  split", 11, {});
      var lines = svgEl("g", {}, g), toks = svgEl("g", {}, g);
      var gx0 = 360 - (4 * 70 + 3 * 16) / 2;
      cols.forEach(function (o, i) {
        var gc = gx0 + i * 86 + 35;
        svgEl("line", { x1: CX[i], y1: 106, x2: gc, y2: 140, stroke: o.c, "stroke-width": 1.4 }, lines);
        svgEl("line", { x1: gc, y1: 222, x2: CX[i], y2: 261, stroke: o.c, "stroke-width": 1.4 }, lines);
        for (var t = 0; t < 5; t++) R(toks, gx0 + i * 86 + t * 14, 186, 11, 11, mix(o.c, t % 2 ? "#1d1c1a" : V.bg, 0.65 + 0.07 * t), null, 2);
      });
      var lg1 = svgEl("g", {}, g); R(lg1, 70, 330, 12, 12, mix(stemColor("vocals"), V.bg, 0.6), null, 2); T(lg1, 90, 340, "own weights per stream", 11, { anchor: "start", weight: 600 });
      var lg2 = svgEl("g", {}, g); R(lg2, 290, 330, 12, 12, "none", "#2a2925", 2, 1.4); T(lg2, 310, 340, "one shared attention", 11, { anchor: "start", weight: 600 });
      return {
        step: function (s) {
          cols.forEach(function (o) {
            var t = s >= 1 ? 0.62 : 0.25;
            o.boxes.concat([o.mlp]).forEach(function (r) { r.setAttribute("fill", mix(o.c, V.bg, t)); r.setAttribute("stroke", mix(o.c, "#1d1c1a", s >= 1 ? 0.8 : 0.4)); });
          });
          shared.setAttribute("fill", s >= 2 ? "#e4ded2" : "#f1eee6"); shared.setAttribute("stroke", s >= 2 ? "#3b3a36" : "#c9c4b9"); shared.setAttribute("stroke-width", s >= 2 ? 2 : 1.4);
          vis(lines, s >= 2); vis(toks, s >= 2); vis(lg1, s >= 1); vis(lg2, s >= 2);
          [lines, toks, lg1, lg2].forEach(function (e) { e.style.transition = "opacity .6s ease"; });
        }
      };
    }
  };

  /* Figure 3: attention along time, then along frequency, over all twelve stem grids. */
  var FIG_TF = {
    title: "Joint attention along time, then frequency",
    viewBox: "0 0 720 430",
    steps: [
      { k: "Twelve latent grids.", t: "Each stem stream is a grid of tokens over time and frequency bands.", d: 2800 },
      { k: "Along time.", t: "Within a frequency band, tokens attend across time, jointly over all twelve streams.", d: 3600 },
      { k: "Along frequency.", t: "Then, at each moment, they attend across frequency bands, again jointly over all streams. A per-stream feed-forward follows, and De-Mix stacks several such blocks.", d: 4200 }
    ],
    build: function (svg) {
      var g = svgEl("g", {}, svg);
      var NT = 6, NF = 8, cs = 8, gp = 2, cells = [], anchors = [];
      VID_SLOTS.forEach(function (s, i) {
        var col = i % 6, row = Math.floor(i / 6);
        var x0 = 34 + col * 113, y0 = row ? 300 : 34;
        T(g, x0, y0 - 6, STEMS[s].short.toLowerCase(), 9.5, { anchor: "start", fill: stemColor(s) });
        for (var f = 0; f < NF; f++) for (var t = 0; t < NT; t++) {
          var r = R(g, x0 + t * (cs + gp), y0 + f * (cs + gp), cs, cs, mix(stemColor(s), V.bg, 0.3), null, 1.2);
          cells.push({ r: r, s: s, f: f, t: t });
        }
        anchors.push({ s: s, x0: x0, y0: y0, row: row });
        if (i === 0) { T(g, x0 - 5, y0 + 12, "freq", 7.5, { anchor: "end", fill: V.ink2 }); T(g, x0, y0 + NF * (cs + gp) + 9, "time →", 7.5, { anchor: "start", fill: V.ink2 }); }
      });
      var pill = svgEl("g", {}, g); var pr = R(pill, 290, 199, 140, 30, "#f6ece6", V.red, 15, 1.5);
      var pt = T(pill, 360, 219, "", 12.5, { weight: 700 });
      var lines = svgEl("g", {}, g);
      var qT = 1, qF = 3;
      return {
        step: function (s) {
          while (lines.firstChild) lines.removeChild(lines.firstChild);
          cells.forEach(function (c) {
            var hl = (s === 1 && c.f === qF) || (s === 2 && c.t === qT);
            c.r.setAttribute("fill", hl ? mix(stemColor(c.s), "#1d1c1a", 0.5) : mix(stemColor(c.s), V.bg, 0.3));
          });
          vis(pill, s >= 1); pt.textContent = s === 2 ? "Joint attn · freq" : "Joint attn · time";
          if (s >= 1) anchors.forEach(function (a) {
            var x = s === 1 ? a.x0 + (NT * (cs + gp)) / 2 : a.x0 + qT * (cs + gp) + cs / 2;
            var y = s === 1 ? a.y0 + qF * (cs + gp) + cs / 2 : (a.row ? a.y0 : a.y0 + NF * (cs + gp));
            var p = svgEl("path", { d: "M" + x + "," + y + " L" + (360 + (x - 360) * 0.18) + "," + (a.row ? 229 : 199), stroke: mix(stemColor(a.s), V.bg, 0.6), "stroke-width": 1.2, fill: "none", pathLength: 1, "stroke-dasharray": 1, "stroke-dashoffset": 1 }, lines);
            p.style.transition = "stroke-dashoffset .8s ease"; void p.getBoundingClientRect(); p.setAttribute("stroke-dashoffset", 0);
          });
        }
      };
    }
  };

  /* Figure 4: FIS-RoPE, flat + intra-sequence positions. */
  var ROPES = ["bass", "vocals", "e_guitar"];
  var ROPE_LBL = { bass: "Bass", vocals: "Vocals", e_guitar: "El. guitar" };
  var FIG_ROPE = {
    title: "FIS-RoPE · flat + intra-sequence positions",
    viewBox: "0 0 720 430",
    steps: [
      { k: "Fifteen tokens.", t: "Three streams of five tokens enter one shared attention.", d: 2400 },
      { k: "Three streams.", t: "Concatenated, they form one sequence.", d: 2400 },
      { k: "Flat index.", t: "The first position runs along the whole concatenated sequence, so every token is unique.", d: 3200 },
      { k: "Per-stream index.", t: "The second position resets at every stream boundary.", d: 3200 },
      { k: "Same timestamp, same angle.", t: "Tokens at the same timestamp in different streams share their per-stream position, so their blue angles match. The head dimensions are split: half rotate by each index.", d: 4600 }
    ],
    build: function (svg) {
      var g = svgEl("g", {}, svg);
      var N = 5, ts = 30, gp = 8, ggp = 16, toks = [];
      var rowW = 15 * ts + 14 * gp + 2 * (ggp - gp), x0 = 360 - rowW / 2;
      var seps = svgEl("g", {}, g);
      ROPES.forEach(function (s, si) {
        var lbl = T(g, 196, 104 + si * 80, ROPE_LBL[s], 12.5, { anchor: "end", weight: 700, fill: stemColor(s) });
        lbl.style.transition = "opacity .5s"; lbl._row = true;
        for (var t = 0; t < N; t++) {
          var tg = svgEl("g", {}, g); tg.style.transition = "transform .9s cubic-bezier(.2,.7,.2,1)";
          var ring = svgEl("circle", { cx: 0, cy: 0, r: 11, fill: "none", stroke: "#b9b5ad", "stroke-width": 1.4 }, tg);
          var sq = R(tg, -ts / 2, -ts / 2, ts, ts, stemColor(s), "none", 6, 2.5);
          var dial = svgEl("circle", { cx: 0, cy: 0, r: 10, fill: "rgba(255,255,255,.28)", stroke: "rgba(0,0,0,.22)", "stroke-width": 1 }, tg);
          var hf = svgEl("line", { x1: 0, y1: 0, x2: 0, y2: -9, stroke: "#c4532f", "stroke-width": 2.2, "stroke-linecap": "round" }, tg);
          var hi = svgEl("line", { x1: 0, y1: 0, x2: 0, y2: -9, stroke: "#2a78d6", "stroke-width": 2.2, "stroke-linecap": "round" }, tg);
          hf.style.transition = hi.style.transition = "transform .9s cubic-bezier(.2,.7,.2,1), opacity .5s";
          var nf = T(tg, 0, ts / 2 + 14, String(si * N + t), 10.5, { fill: "#c4532f", weight: 700 });
          var ni = T(tg, 0, ts / 2 + 27, String(t), 10.5, { fill: "#2a78d6", weight: 700 });
          toks.push({ g: tg, si: si, t: t, k: si * N + t, ring: ring, sq: sq, dial: dial, hf: hf, hi: hi, nf: nf, ni: ni, lbl: lbl });
        }
      });
      for (var b = 1; b < 3; b++) {
        var sx = x0 + b * (N * (ts + gp) - gp + ggp) - ggp / 2;
        svgEl("line", { x1: sx, y1: 150, x2: sx, y2: 210, stroke: "#8fb6d8", "stroke-width": 1.6 }, seps);
      }
      var vline = svgEl("line", { x1: 0, y1: 70, x2: 0, y2: 318, stroke: V.gray, "stroke-dasharray": "4 5", "stroke-width": 1.2 }, g);
      var sameT = T(g, 0, 62, "same timestamp → same blue angle", 11, { fill: V.ink2 });
      var lg = svgEl("g", { transform: "translate(150,362)" }, g);
      var lgF = svgEl("g", {}, lg); R(lgF, 0, -9, 10, 10, "#c4532f", null, 2); T(lgF, 16, 0, "flat index: runs along the whole concatenated sequence", 11, { anchor: "start" });
      var lgI = svgEl("g", {}, lg); R(lgI, 0, 9, 10, 10, "#2a78d6", null, 2); T(lgI, 16, 18, "per-stream index: resets at every stream boundary", 11, { anchor: "start" });
      var lgH = T(lg, 0, 38, "head dims split: half rotate by each index", 10, { anchor: "start", fill: V.ink2 });
      return {
        step: function (s) {
          var stag = s >= 4;
          toks.forEach(function (o) {
            var x = stag ? 230 + o.t * 92 : x0 + o.k * (ts + gp) + o.si * (ggp - gp) + ts / 2;
            var y = stag ? 100 + o.si * 80 : 180;
            o.g.style.transform = "translate(" + x + "px," + y + "px)";
            vis(o.ring, s === 0); vis(o.sq, s >= 1); vis(o.dial, s >= 1);
            vis(o.hf, s >= 2); vis(o.hi, s >= 3); vis(o.nf, s >= 2); vis(o.ni, s >= 3);
            o.hf.style.transform = "rotate(" + (o.k * 24) + "deg)";
            o.hi.style.transform = "rotate(" + (o.t * 72) + "deg)";
            o.sq.setAttribute("stroke", stag && o.t === 2 ? "#1d1c1a" : "none");
            o.sq.setAttribute("fill", stag && o.t === 2 ? mix(stemColor(ROPES[o.si]), "#1d1c1a", 0.65) : stemColor(ROPES[o.si]));
            o.lbl.style.opacity = stag ? 1 : 0;
          });
          vis(seps, s === 3);
          var lx = 230 + 2 * 92;
          vline.setAttribute("x1", lx); vline.setAttribute("x2", lx); sameT.setAttribute("x", lx + 2);
          vis(vline, stag); vis(sameT, stag);
          vis(lgF, s >= 2); vis(lgI, s >= 3); vis(lgH, s >= 4);
        }
      };
    }
  };

  /* Figure 5: the anchor sampler and the window. */
  var HOURS = { drums: 635, bass: 541, keys: 454, vocals: 213, e_guitar: 184, ac_guitar: 184, piano: 168, strings: 126, wind: 109, sfx: 85, pitched_perc: 52, sitar: 14 };
  var HSHORT = { drums: "drums", bass: "bass", keys: "keys", vocals: "vox", e_guitar: "e.gtr", ac_guitar: "ac.gtr", piano: "piano", strings: "strings", wind: "wind", sfx: "sfx", pitched_perc: "p.prc", sitar: "sitar" };
  var TL = [
    ["sitar", "Sitar · anchor", [[0.10, 0.22], [0.55, 0.78]]],
    ["drums", "Drums", [[0, 1]]],
    ["bass", "Bass", [[0.05, 0.95]]],
    ["vocals", "Vocals", [[0.30, 0.50], [0.62, 0.92]]],
    ["strings", "Strings", [[0.15, 0.35]]],
    ["keys", "Keys", [[0, 0.30], [0.62, 1]]]
  ];
  var FIG_ANCHOR = {
    title: "Building a training example",
    viewBox: "0 0 720 400",
    steps: [
      { k: "Skewed data.", t: "Activated hours per stem type span two orders of magnitude, from 635 h of drums to 14 h of sitar.", d: 3200 },
      { k: "Uniform anchors.", t: "Each example is built around an anchor stem type drawn uniformly over the twelve, so rare stems anchor as often as common ones.", d: 3600 },
      { k: "Anchor: sitar.", t: "Say the sampler draws sitar.", d: 2600 },
      { k: "A window.", t: "A window is drawn inside the anchor's activated (non-silent) regions.", d: 3200 },
      { k: "Sum into the mix.", t: "Every other stem of the song active in that window is summed into the mixture, so the stem count follows the recording.", d: 3600 }
    ],
    build: function (svg) {
      vdefs(svg);
      var g = svgEl("g", {}, svg);
      var keys = Object.keys(HOURS);
      var hg = svgEl("g", {}, g), pg = svgEl("g", {}, g), samp = svgEl("g", {}, g);
      T(hg, 230, 26, "data hours", 11.5, { fill: V.ink2 });
      keys.forEach(function (s, i) {
        var y = 38 + i * 26, w = Math.max(10, Math.log10(HOURS[s]) / Math.log10(700) * 240 - 60);
        T(hg, 104, y + 13, HSHORT[s], 10.5, { anchor: "end", fill: stemColor(s) });
        R(hg, 110, y, w, 18, stemColor(s), null, 3);
      });
      A(samp, "M410,190 L470,190"); T(samp, 440, 182, "anchor sampler", 10, { fill: V.ink2 });
      T(pg, 560, 26, "P(anchor)", 11.5, { fill: V.ink2 });
      var sitarBox;
      keys.forEach(function (s, i) {
        var y = 38 + i * 26;
        R(pg, 510, y, 60, 18, stemColor(s), null, 3); T(pg, 580, y + 13, "1/12", 10.5, { anchor: "start" });
        if (s === "sitar") sitarBox = R(pg, 504, y - 4, 106, 26, "none", "#7a45c0", 5, 1.8);
      });
      var anchorT = T(pg, 560, 368, "anchor: sitar", 11, { weight: 700, fill: stemColor("sitar") });
      var tl = svgEl("g", {}, g), x0 = 170, x1 = 680, W = x1 - x0;
      TL.forEach(function (row, i) {
        var y = 50 + i * 40;
        T(tl, x0 - 10, y + 11, row[1], 11, { anchor: "end", weight: 700, fill: stemColor(row[0]) });
        R(tl, x0, y, W, 14, mix(stemColor(row[0]), V.bg, 0.16), null, 4);
        row[2].forEach(function (sg) { R(tl, x0 + sg[0] * W, y, (sg[1] - sg[0]) * W, 14, stemColor(row[0]), null, 4); });
      });
      var win = svgEl("g", {}, g);
      R(win, x0 + 0.60 * W, 36, 0.13 * W, 238, "none", "#1d1c1a", 4, 1.6);
      T(win, x0 + 0.665 * W, 30, "window", 11, { weight: 700 });
      var sum = svgEl("g", {}, g);
      var wc = x0 + 0.665 * W;
      TL.forEach(function (row, i) {
        var y = 57 + i * 40, has = row[2].some(function (sg) { return sg[0] < 0.73 && sg[1] > 0.60; });
        if (has) svgEl("line", { x1: wc, y1: y, x2: 360 + (i - 2.5) * 6, y2: 318, stroke: mix(stemColor(row[0]), V.bg, 0.75), "stroke-width": 1.2 }, sum);
      });
      R(sum, 310, 318, 100, 28, "#f6f4ef", "#1d1c1a", 14, 1.6); T(sum, 360, 337, "Σ → mix", 12.5, { weight: 700 });
      [hg, pg, samp, tl, win, sum, sitarBox, anchorT].forEach(function (e) { e.style.transition = "opacity .6s ease"; });
      return {
        step: function (s) {
          vis(hg, s <= 2); vis(samp, s >= 1 && s <= 2); vis(pg, s >= 1 && s <= 2);
          vis(sitarBox, s === 2); vis(anchorT, s === 2);
          vis(tl, s >= 3); vis(win, s >= 3); vis(sum, s >= 4);
        }
      };
    }
  };

  /* ---- Motivation figures: redrawn from the elaborated explainer's motivation slides. */
  var SIMM = [
    [null, -.33, -.33, -.41, -.30, -.48, -.44, -.41, -.54, -.25, -.28, -.42],
    [-.33, null, -.11, -.01, .00, .05, -.08, -.13, .02, -.07, -.01, .02],
    [-.33, -.11, null, -.04, .09, .07, .36, .20, .13, .23, .30, .10],
    [-.41, -.01, -.04, null, .17, .26, .20, .79, .51, .26, .57, .34],
    [-.30, .00, .09, .17, null, .53, .11, .34, .16, .61, .24, .40],
    [-.48, .05, .07, .26, .53, null, .38, .14, .32, .48, .28, .18],
    [-.44, -.08, .36, .20, .11, .38, null, .30, .29, .35, .18, .65],
    [-.41, -.13, .20, .79, .34, .14, .30, null, .60, .01, .52, .45],
    [-.54, .02, .13, .51, .16, .32, .29, .60, null, .61, .22, .39],
    [-.25, -.07, .23, .26, .61, .48, .35, .01, .61, null, .28, .51],
    [-.28, -.01, .30, .57, .24, .28, .18, .52, .22, .28, null, .20],
    [-.42, .02, .10, .34, .40, .18, .65, .45, .39, .51, .20, null]
  ];
  var SIMLBL = ["drums", "bass", "vox", "piano", "ac.gtr", "e.gtr", "wind", "p.prc", "keys", "sitar", "sfx", "strings"];
  var HRS_ORDER = [["drums", "Drums", 635], ["bass", "Bass", 541], ["keys", "Keys", 454], ["vocals", "Vocals", 213], ["e_guitar", "El. guitar", 184], ["ac_guitar", "Ac. guitar", 184], ["piano", "Piano", 168], ["strings", "Strings", 126], ["wind", "Wind", 109], ["sfx", "SFX", 85], ["pitched_perc", "Pitched perc.", 52], ["sitar", "Sitar", 14]];
  function person(g, x, y, c) {
    var p = svgEl("g", { transform: "translate(" + x + "," + y + ")" }, g);
    svgEl("circle", { cx: 0, cy: -4, r: 4.6, fill: c }, p);
    svgEl("path", { d: "M-6.5,9 Q-6.5,1.5 0,1.5 Q6.5,1.5 6.5,9 Z", fill: c }, p);
    svgEl("path", { d: "M-5.6,-4.5 A5.8,5.8 0 0 1 5.6,-4.5", fill: "none", stroke: mix(c, "#1d1c1a", 0.55), "stroke-width": 1.3 }, p);
    return p;
  }
  function pill(g, x, y, w, txt, c, opts) {
    opts = opts || {};
    var p = svgEl("g", {}, g);
    R(p, x, y, w, opts.h || 18, mix(c, V.bg, opts.t == null ? 0.28 : opts.t), c, (opts.h || 18) / 2, 1.3);
    T(p, x + w / 2, y + (opts.h || 18) / 2 + 4, txt, opts.size || 10, { weight: 700 });
    return p;
  }
  function fadeAll(list) { list.forEach(function (e) { e.style.transition = "opacity .55s ease"; }); }

  var FIG_DATA = {
    title: "Beyond four stems: the data",
    viewBox: "0 0 720 440",
    steps: [
      { k: "Scarce data.", t: "Public multitrack data is scarce: the largest public multitrack dataset has 240 songs.", d: 6000 },
      { k: "Four stems.", t: "So most current models separate just four stems: vocals, drums, bass, and a residual “other” that absorbs every guitar, key, string and wind.", d: 8000 },
      { k: "Twelve stems.", t: "We extended the task to twelve stems: about 400 professional musicians and producers annotated ~15,000 stemmed songs. Yet data scale is not the only obstacle; three properties of stem data become binding at once.", d: 10000 },
      { k: "(i) Entangled targets.", t: "Within-song similarity of stem embeddings, from a classifier trained to tell stems apart.", d: 6400 },
      { k: "(i) Entangled targets.", t: "Drums and bass stand apart, and vocals already overlaps with wind and SFX. Every stem beyond the standard four has a counterpart at a similarity of at least 0.45, e.g. piano and pitched percussion at 0.79.", d: 10400 },
      { k: "(ii) Subjective labels.", t: "Naming a stem's instrument is subjective, even for skilled professionals: three annotators labeled every stem.", d: 6800 },
      { k: "(ii) Subjective labels.", t: "All three agreed on only 56.4% of stems. Keeping every label two of them share retains 94.0% of stems, and allows more than one label per stem.", d: 9200 },
      { k: "(iii) Skewed presence.", t: "Instrument presence is heavily skewed: activated hours per stem type span two orders of magnitude.", d: 6800 },
      { k: "(iii) Skewed presence.", t: "Sitar has ~16.5× fewer hours than the average stem, and under-represented stems naturally risk collapsing to silence.", d: 8400 }
    ],
    build: function (svg) {
      vdefs(svg);
      var g = svgEl("g", {}, svg), S = [];
      // 0: 240 songs
      var s0 = svgEl("g", {}, g); S.push(s0);
      T(s0, 360, 150, "240", 108, { weight: 800 });
      T(s0, 360, 190, "songs", 22, {});
      T(s0, 360, 214, "in the largest public multitrack dataset", 13, { fill: V.ink2 });
      for (var i = 0; i < 240; i++) svgEl("circle", { cx: 160 + (i % 40) * 10.3, cy: 262 + Math.floor(i / 40) * 10, r: 2.6, fill: stemColor(SLOT_ORDER[i % 12]) }, s0);
      // 1: four stems + other
      var s1 = svgEl("g", {}, g); S.push(s1);
      [["Vocals", "vocals", 130], ["Drums", "drums", 236], ["Bass", "bass", 342]].forEach(function (b) {
        R(s1, b[2], 90, 94, 78, mix(stemColor(b[1]), V.bg, 0.3), stemColor(b[1]), 8, 1.8); T(s1, b[2] + 47, 135, b[0], 16, { weight: 700 });
      });
      R(s1, 450, 90, 160, 290, "#dad6ce", "#9d988f", 10, 1.6);
      T(s1, 530, 116, "“other”", 17, { weight: 700 }); T(s1, 530, 133, "residual", 10.5, { fill: V.ink2 });
      [["El. guitar", "e_guitar"], ["Ac. guitar", "ac_guitar"], ["Piano", "piano"], ["Keys", "keys"], ["Strings", "strings"], ["Wind", "wind"], ["Pitched perc.", "pitched_perc"], ["Sitar", "sitar"], ["SFX", "sfx"]].forEach(function (p, k) {
        pill(s1, k % 2 ? 532 : 460, 146 + k * 25, 72, p[0], stemColor(p[1]));
      });
      // 2: annotators + 15,000 + three challenges
      var s2 = svgEl("g", {}, g); S.push(s2);
      for (var r = 0; r < 4; r++) for (var c = 0; c < 10; c++) person(s2, 70 + c * 20, 70 + r * 30, stemColor(SLOT_ORDER[(c + r * 3) % 12]));
      T(s2, 160, 222, "~400", 44, { weight: 800 }); T(s2, 160, 244, "musicians & producers", 12, { fill: V.ink2 });
      T(s2, 470, 150, "~15,000", 56, { weight: 800 }); T(s2, 470, 176, "annotated songs", 13, { fill: V.ink2 });
      [["i", "Entangled targets", 60], ["ii", "Subjective labels", 270], ["iii", "Skewed presence", 480]].forEach(function (ch) {
        R(s2, ch[2], 310, 190, 46, "#efebe4", null, 8);
        T(s2, ch[2] + 22, 338, ch[0], 14, { weight: 700, fill: "#c0402f" }); T(s2, ch[2] + 108, 338, ch[1], 13.5, { weight: 700 });
      });
      // 3-4: heatmap
      var s3 = svgEl("g", {}, g); S.push(s3);
      T(s3, 360, 30, "(i) Within-song similarity of stem embeddings", 14, { weight: 700 });
      T(s3, 360, 46, "from a classifier trained to tell stems apart", 10.5, { fill: V.ink2 });
      var hx = 230, hy = 58, cs = 26;
      for (var a = 0; a < 12; a++) {
        T(s3, hx - 6, hy + a * cs + 17, SIMLBL[a], 10, { anchor: "end", fill: stemColor(SLOT_ORDER[a]) });
        T(s3, hx + a * cs + 13, hy + 12 * cs + 13, SIMLBL[a], 8.5, { fill: stemColor(SLOT_ORDER[a]) });
        for (var b = 0; b < 12; b++) {
          var v = SIMM[a][b], t = v == null ? 0 : (v + 0.55) / 1.35;
          R(s3, hx + b * cs + 1, hy + a * cs + 1, cs - 2, cs - 2, v == null ? "#ebe8e1" : mix("#b5452d", "#efe9e1", Math.max(0, Math.min(1, t))), null, 2);
          if (v != null) T(s3, hx + b * cs + 13, hy + a * cs + 17, (v < 0 ? "−" : "") + Math.abs(v).toFixed(2).replace(/^0/, ""), 8, { fill: t > 0.62 ? "#fff" : V.ink });
        }
      }
      var grad = svgEl("linearGradient", { id: "df-simg", x1: 0, x2: 0, y1: 0, y2: 1 }, svg.querySelector("defs"));
      svgEl("stop", { offset: 0, "stop-color": "#b5452d" }, grad); svgEl("stop", { offset: 1, "stop-color": "#efe9e1" }, grad);
      R(s3, hx + 12 * cs + 18, hy, 10, 12 * cs, "url(#df-simg)", null, 2);
      T(s3, hx + 12 * cs + 33, hy + 8, "0.8", 9, { anchor: "start", fill: V.ink2 }); T(s3, hx + 12 * cs + 33, hy + 12 * cs, "−0.55", 9, { anchor: "start", fill: V.ink2 });
      var boxVDB = R(s3, hx, hy, 3 * cs, 3 * cs, "none", "#1d1c1a", 3, 2);
      var boxRest = R(s3, hx + 3 * cs, hy + 3 * cs, 9 * cs, 9 * cs, "none", "#b5452d", 3, 2);
      var vocRow = R(s3, hx, hy + 2 * cs, 12 * cs, cs, "none", "#c1a846", 3, 2.2);
      S.push(s3); // index 4 reuses the heatmap
      // 5-6: annotators
      var s5 = svgEl("g", {}, g); S.push(s5);
      T(s5, 360, 38, "(ii) Which instrument is this stem?", 14, { weight: 700 });
      [["Annotator A", 2], ["Annotator B", 1], ["Annotator C", 2]].forEach(function (an, k) {
        var y = 80 + k * 50; person(s5, 150, y, "#1d1c1a");
        T(s5, 172, y + 4, an[0], 12, { anchor: "start", fill: V.ink2 });
        pill(s5, 320, y - 10, 92, "Sitar", stemColor("sitar"), { h: 22, size: 11 });
        if (an[1] > 1) pill(s5, 424, y - 10, 112, "Pitched perc.", stemColor("pitched_perc"), { h: 22, size: 11 });
      });
      var agree = svgEl("g", {}, s5);
      T(agree, 260, 254, "all 3 agree", 12, { anchor: "end" }); R(agree, 270, 243, 300, 16, "#ece8e1", null, 4);
      var bar1 = R(agree, 270, 243, 0, 16, "#cb613c", null, 4); T(agree, 445, 256, "56.4%", 12, { anchor: "start", weight: 700 });
      var agree2 = svgEl("g", {}, s5);
      T(agree2, 260, 284, "≥ 2 of 3 agree", 12, { anchor: "end" }); R(agree2, 270, 273, 300, 16, "#ece8e1", null, 4);
      var bar2 = R(agree2, 270, 273, 0, 16, "#3e8179", null, 4); T(agree2, 548, 286, "94.0%", 12, { anchor: "end", weight: 700, fill: "#fff" });
      var kept = svgEl("g", {}, s5);
      R(kept, 200, 312, 380, 62, "#efebe4", null, 8);
      T(kept, 220, 334, "kept labels = ∪ᵢ≠ⱼ (Aᵢ ∩ Aⱼ)  — a stem may carry several", 11.5, { anchor: "start" });
      pill(kept, 220, 344, 70, "Sitar", stemColor("sitar")); T(kept, 300, 357, "+", 13, { weight: 700 }); pill(kept, 312, 344, 104, "Pitched perc.", stemColor("pitched_perc"));
      S.push(s5);
      // 7-8: hours
      var s7 = svgEl("g", {}, g); S.push(s7);
      T(s7, 360, 30, "(iii) Activated hours per stem type (log scale)", 14, { weight: 700 });
      var bx = 230, bw = 360, avgX = bx + Math.log10(230) / Math.log10(700) * bw;
      HRS_ORDER.forEach(function (h, k) {
        var y = 46 + k * 30, w = Math.log10(h[2]) / Math.log10(700) * bw;
        T(s7, bx - 8, y + 15, h[1], 12, { anchor: "end", weight: 700, fill: stemColor(h[0]) });
        var rr = R(s7, bx, y, w, 20, mix(stemColor(h[0]), V.bg, h[0] === "sitar" ? 1 : 0.8), null, 3); rr._sitar = h[0] === "sitar";
        T(s7, bx + w + 6, y + 15, h[2] + " h", 10.5, { anchor: "start", fill: V.ink2 });
      });
      svgEl("line", { x1: avgX, y1: 42, x2: avgX, y2: 412, stroke: "#9d988f", "stroke-dasharray": "3 4" }, s7);
      T(s7, avgX, 424, "average ≈ 230 h", 9.5, { fill: V.ink2 });
      var sitarNote = svgEl("g", {}, s7); R(sitarNote, 380, 377, 214, 22, "#efebe4", null, 6);
      T(sitarNote, 487, 392, "~16.5× fewer hours than average", 11, { weight: 700, fill: stemColor("sitar") });
      S.push(s7);
      fadeAll(S.concat([boxVDB, boxRest, vocRow, agree, agree2, kept, sitarNote]));
      return {
        step: function (s) {
          var show = [0, 1, 2, 3, 3, 5, 5, 7, 7][s];
          [s0, s1, s2, s3, s5, s7].forEach(function (e, k) { vis(e, [0, 1, 2, 3, 5, 7][k] === show); });
          vis(boxVDB, s === 4); vis(boxRest, s === 4); vis(vocRow, s === 4, 0.9);
          vis(agree, s === 6); vis(agree2, s === 6); vis(kept, s === 6);
          bar1.style.transition = bar2.style.transition = "width 1s ease";
          bar1.setAttribute("width", s === 6 ? 300 * 0.564 : 0); bar2.setAttribute("width", s === 6 ? 300 * 0.94 : 0);
          vis(sitarNote, s === 8);
        }
      };
    }
  };

  var FIG_HYP = {
    title: "Hypothesis and how we test it",
    viewBox: "0 0 720 430",
    steps: [
      { k: "Entanglement, or data?", t: "What makes a stem hard to separate: how entangled its spectrum is with other stems, or how much data it has?", d: 3400 },
      { k: "Hypothesis.", t: "We hypothesize that separation difficulty depends more on spectral entanglement than on how often a stem appears in the data.", d: 4200 },
      { k: "Testing it.", t: "To test it, we included sitar as a proof of concept: a distinct spectral profile with very little data (14 h).", d: 4200 },
      { k: "Testing it.", t: "Broader stems such as pitched percussion and SFX have more data, but overlap heavily with keys, piano, guitars and drums. If the hypothesis holds, sitar separates well and they do not.", d: 5600 },
      { k: "Controlled test.", t: "We then remove the imbalance: every stem is capped at ~14 h and a 46M model is trained on that subset and on the full corpus. The mean drops by 1.1 dB, but bass, drums and vocals still lead, and the gap to the other nine stems narrows only from 8.3 to 7.0 dB.", d: 7200 }
    ],
    build: function (svg) {
      vdefs(svg);
      var g = svgEl("g", {}, svg);
      var hyp = svgEl("g", {}, g);
      T(hyp, 360, 60, "Hypothesis", 30, { weight: 800 });
      var q = T(hyp, 360, 130, "?", 30, { weight: 700, fill: V.ink2 });
      svgEl("path", { d: "M340,262 L360,236 L380,262 Z", fill: "#1d1c1a" }, hyp);
      svgEl("line", { x1: 322, y1: 263, x2: 398, y2: 263, stroke: "#1d1c1a", "stroke-width": 4, "stroke-linecap": "round" }, hyp);
      var beam = svgEl("g", {}, hyp); beam.style.transition = "transform 1s cubic-bezier(.2,.7,.2,1)"; beam.style.transformOrigin = "360px 236px";
      svgEl("line", { x1: 150, y1: 236, x2: 570, y2: 236, stroke: "#1d1c1a", "stroke-width": 2.6 }, beam);
      var left = svgEl("g", {}, beam), right = svgEl("g", {}, beam);
      [left, right].forEach(function (pan, k) {
        var x = k ? 570 : 150, c = k ? ["#dce6e1", "#3e8179"] : ["#f1d9d0", "#b5452d"];
        svgEl("path", { d: "M" + x + ",236 L" + (x - 30) + ",290 M" + x + ",236 L" + (x + 30) + ",290", stroke: c[1], "stroke-width": 1.3, fill: "none" }, pan);
        var lab = svgEl("g", {}, pan); lab._x = x;
        R(lab, x - 56, 290, 112, 50, c[0], c[1], 6, 1.6);
        T(lab, x, 311, k ? "Data" : "Spectral", 13.5, { weight: 700 }); T(lab, x, 328, k ? "presence" : "entanglement", 13.5, { weight: 700 });
        pan._lab = lab;
      });
      var verdict = svgEl("g", {}, hyp); R(verdict, 210, 372, 300, 30, "#efebe4", null, 15);
      T(verdict, 360, 392, "difficulty follows entanglement  >  data presence", 12.5, { weight: 700 });
      // testing it
      var test = svgEl("g", {}, g);
      T(test, 360, 50, "Testing it", 26, { weight: 800 });
      T(test, 160, 176, "distinct profile, little data", 12, { fill: V.ink });
      svgEl("circle", { cx: 160, cy: 226, r: 30, fill: stemColor("sitar"), "fill-opacity": 0.18, stroke: stemColor("sitar"), "stroke-width": 1.8 }, test);
      T(test, 160, 224, "Sitar", 13, { weight: 700 }); T(test, 160, 240, "14 h", 10.5, { fill: V.ink2 });
      R(test, 106, 272, 108, 22, "#b5452d", null, 11); T(test, 160, 287, "proof of concept", 11, { weight: 700, fill: "#fff" });
      /* slide 3: background stems, transparent and apart (no overlap) */
      var vnote = T(test, 360, 418, "Circles are for visualization only: not drawn to scale.", 10.5, { fill: V.ink2 });
      var others = svgEl("g", {}, test);
      [["Piano", "piano", 490, 165], ["El. guitar", "e_guitar", 600, 160], ["Keys", "keys", 485, 300], ["Drums", "drums", 605, 305]].forEach(function (o) {
        svgEl("circle", { cx: o[2], cy: o[3], r: 46, fill: stemColor(o[1]), "fill-opacity": 0.14, stroke: stemColor(o[1]), "stroke-width": 1.6 }, others);
        T(others, o[2] + (o[2] < 545 ? -14 : 14), o[3] + (o[3] < 230 ? -18 : 26), o[0], 11.5, { weight: 700, fill: mix(stemColor(o[1]), "#1d1c1a", 0.7) });
      });
      /* slide 4: the broad stems, overlapping each other and the background */
      var over = svgEl("g", {}, test);
      [["Pitched perc.", "pitched_perc", 518, 233, "52 h"], ["SFX", "sfx", 580, 236, "85 h"]].forEach(function (o) {
        svgEl("circle", { cx: o[2], cy: o[3], r: 50, fill: stemColor(o[1]), "fill-opacity": 0.2, stroke: stemColor(o[1]), "stroke-width": 2 }, over);
        T(over, o[2] + (o[1] === "sfx" ? 16 : -16), o[3] - 2, o[0], 12, { weight: 700 }); T(over, o[2] + (o[1] === "sfx" ? 16 : -16), o[3] + 13, o[4], 10.5, {});
      });
      R(over, 460, 372, 170, 24, "#efebe4", null, 12); T(over, 545, 388, "more data — but heavy overlap", 11, { weight: 700 });
      /* slide 5: controlled 14 h/stem test (App. P): mean of bass/drums/vocals vs mean of the other nine stems */
      var ctrl = svgEl("g", {}, g);
      T(ctrl, 360, 50, "Controlled test", 26, { weight: 800 });
      T(ctrl, 360, 78, "every stem capped at ~14 h · same 46M model · internal held-out set", 11.5, { fill: V.ink2 });
      var base = 330, px = 15;
      svgEl("line", { x1: 90, y1: base, x2: 630, y2: base, stroke: "#1d1c1a", "stroke-width": 1.4 }, ctrl);
      [["Full data", 230, 12.15, 3.87, "8.3 dB"], ["14 h / stem", 490, 10.07, 3.06, "7.0 dB"]].forEach(function (c) {
        var x = c[1], hv = c[2] * px, ho = c[3] * px;
        R(ctrl, x - 74, base - hv, 64, hv, "#3e8179", null, 4);
        R(ctrl, x + 10, base - ho, 64, ho, "#c7c3ba", null, 4);
        T(ctrl, x - 42, base - hv - 8, c[2].toFixed(1), 12, { weight: 700 });
        T(ctrl, x + 42, base - ho - 8, c[3].toFixed(1), 12, { weight: 700 });
        T(ctrl, x - 42, base + 16, "Bass · Drums", 10.5, { fill: V.ink2 }); T(ctrl, x - 42, base + 29, "· Vocals", 10.5, { fill: V.ink2 });
        T(ctrl, x + 42, base + 16, "other nine", 10.5, { fill: V.ink2 });
        T(ctrl, x, base + 50, c[0], 13.5, { weight: 700 });
        var y1 = base - hv, y2 = base - ho, bx = x + 82;
        svgEl("path", { d: "M" + (bx - 4) + "," + y1 + " H" + bx + " V" + y2 + " H" + (bx - 4), stroke: "#b5452d", "stroke-width": 1.6, fill: "none" }, ctrl);
        T(ctrl, bx + 6, (y1 + y2) / 2 + 4, "gap " + c[4], 11.5, { anchor: "start", weight: 700, fill: "#b5452d" });
      });
      var ctrlV = svgEl("g", {}, ctrl); R(ctrlV, 150, 400, 420, 26, "#efebe4", null, 13);
      T(ctrlV, 360, 417, "data shifts how well a stem separates, not which stems are easy", 12, { weight: 700 });
      fadeAll([hyp, test, q, verdict, others, over, ctrl]);
      return {
        step: function (s) {
          vis(hyp, s <= 1); vis(test, s >= 2 && s <= 3); vis(ctrl, s >= 4);
          vis(q, s === 0); vis(verdict, s === 1);
          var ang = s >= 1 ? -6 : 0;
          beam.style.transform = "rotate(" + ang + "deg)";
          [left, right].forEach(function (pan) { pan._lab.style.transition = "transform 1s cubic-bezier(.2,.7,.2,1)"; pan._lab.style.transformOrigin = pan._lab._x + "px 236px"; pan._lab.style.transform = "rotate(" + (-ang) + "deg)"; });
          vis(others, s >= 2); vis(over, s >= 3);
        }
      };
    }
  };

  /* ------------------------------------------------------------------ results */
  /* Generic table: spec = {columns, header?, groups:[{label, rows:[{cells, ours}]}], noBold?, stemColumns?}.
   * Bold marks the best numeric value per column within each group. */
  function tableHTML(spec, dense) {
    var cols = spec.columns, nb = spec.noBold || [], sc = spec.stemColumns || {};
    var head = (spec.header ? "<tr>" + spec.header.map(function (hc) { return '<th colspan="' + hc[1] + '" class="grp">' + esc(hc[0]) + "</th>"; }).join("") + "</tr>" : "") +
      "<tr>" + cols.map(function (c) { return "<th>" + (sc[c] ? '<span class="sw" style="background:' + stemColor(sc[c]) + '"></span>' : "") + esc(c.trim()) + "</th>"; }).join("") + "</tr>";
    var ranked = false, altUsed = {};
    /* groups that share a rankSet are ranked together (default: each group alone) */
    function rowsInSet(g, gi) {
      if (g.rankSet == null) return g.rows;
      return spec.groups.filter(function (x) { return x.rankSet === g.rankSet; }).reduce(function (a, x) { return a.concat(x.rows); }, []);
    }
    var body = spec.groups.map(function (g, gi) {
      /* best and second-best distinct value per column, within the rank set */
      var pool = rowsInSet(g, gi);
      var rank = cols.map(function (c, ci) {
        if (ci === 0 || nb.indexOf(c) >= 0) return null;
        var vs = pool.map(function (r) { return r.cells[ci]; }).filter(function (v) { return typeof v === "number"; });
        var u = vs.filter(function (v, i) { return vs.indexOf(v) === i; }).sort(function (x, y) { return y - x; });
        return u.length > 1 ? [u[0], u[1]] : null;
      });
      return (g.label ? '<tr class="grp-row' + (g.separator ? " sep" : "") + '"><td colspan="' + cols.length + '">' + esc(g.label) + "</td></tr>" : "") +
        g.rows.map(function (r) {
          return '<tr class="' + (r.ours ? "is-ours" : "") + '">' + r.cells.map(function (v, ci) {
            if (ci === 0) { var lead = (String(v).match(/^ */) || [""])[0].length; return '<td style="padding-left:' + (lead * 7 + (r.ours ? 12 : 0)) + 'px">' + esc(String(v).trim()) + (r.note ? ' <span class="df-row-note">' + esc(r.note) + "</span>" : "") + "</td>"; }
            var txt = v == null ? "–" : (typeof v === "number" ? v.toFixed(2) : esc(v));
            var k = rank[ci] && typeof v === "number" ? (v === rank[ci][0] ? "best" : v === rank[ci][1] ? "second" : "") : "";
            if (k) { ranked = true; if (g.rankStyle) altUsed[g.rankStyle] = g.rankLabel || g.label; }
            return '<td class="' + (k ? "rk " + k + (g.rankStyle ? " rk-" + g.rankStyle : "") : "") + (ci && nb.indexOf(cols[ci]) >= 0 && typeof v !== "number" ? " muted" : "") + '">' + (k ? "<span>" + txt + "</span>" : txt) + "</td>";
          }).join("") + "</tr>";
        }).join("");
    }).join("");
    var alts = Object.keys(altUsed);
    var legend = !ranked ? "" : '<div class="df-rank-key">' +
      (alts.length ? '<span class="df-rank-grp">' + esc(spec.rankLabel || "other rows") + "</span>" : "") +
      '<span class="rk best"><span>best</span></span><span class="rk second"><span>second best</span></span>' +
      alts.map(function (a) {
        return '<span class="df-rank-grp">' + esc(altUsed[a]) + '</span><span class="rk best rk-' + a + '"><span>best</span></span><span class="rk second rk-' + a + '"><span>second best</span></span>';
      }).join("") + "</div>";
    return '<div class="df-table-wrap"><table class="df-table' + (dense ? " df-table--dense" : "") + '"><thead>' + head + "</thead><tbody>" + body + "</tbody></table></div>" + legend;
  }
  function head2(t, cap) { return '<div class="df-block-head"><h2 class="df-block-title">' + esc(t) + '</h2><p class="df-block-lede">' + esc(cap) + "</p></div>"; }

  function renderResults(main) {
    var R = C.results;
    var M = R.main;
    var maxV = Math.max.apply(null, M.bars.map(function (b) { return b.value; }));
    var baseBest = Math.max.apply(null, M.bars.filter(function (b) { return !b.ours; }).map(function (b) { return b.value; }));
    main.innerHTML =
      '<div class="df-container">' +
      '<header class="df-page-head"><div class="df-eyebrow">Results</div><h1 class="df-page-title">Twelve stems, and better at each</h1>' +
      '<p class="df-page-lede">' + esc(R.lede) + "</p></header>" +
      '<section class="df-section"><div class="df-grid df-grid-4">' + R.kpis.map(function (k) {
        return '<div class="df-card"><div class="df-kpi-v">' + esc(k.value) + "<small>" + esc(k.unit) + '</small></div><div class="df-kpi-l">' + esc(k.label) + "</div>" + (k.note ? '<div class="df-kpi-n">' + esc(k.note) + "</div>" : "") + "</div>";
      }).join("") + "</div></section>" +
      '<section class="df-section">' + head2(M.title, M.caption) +
      '<div class="df-card"><div class="df-hbar" id="hbar-main">' + M.bars.map(function (b) {
        var o = b.ours ? " ours" : "";
        return '<div class="lab' + o + '">' + esc(b.name) + '</div><div class="track"><div class="fill' + o + (b.light ? " light" : "") + '" data-w="' + (b.value / (maxV * 1.06) * 100).toFixed(1) + '"></div></div>' +
          '<div class="val' + o + '">' + b.value.toFixed(2) + (b.name === M.deltaFrom ? '<span class="delta">+' + (b.value - baseBest).toFixed(2) + "</span>" : "") + "</div>";
      }).join("") + "</div></div></section>" +
      '<section class="df-section">' + head2(R.table1.title, R.table1.caption) + '<div class="df-card">' + tableHTML(R.table1, true) + "</div></section>" +
      '<section class="df-section">' + head2(R.ablation.title, R.ablation.caption) +
      '<div class="df-card">' + tableHTML(R.ablation.table, false) + '<p class="df-note">' + esc(R.ablation.table.caption) + "</p></div></section>" +
      '<section class="df-section"><div class="df-grid df-grid-2">' +
      "<div>" + head2(R.entanglement.title, R.entanglement.caption) +
      '<div class="df-card"><div class="df-hyp" id="hyp"><div></div><div class="df-hyp-head">DeFormer cSDR (dB)</div><div class="df-hyp-head">data hours</div>' +
      R.entanglement.rows.map(function (r) {
        return '<div class="lab" style="color:' + stemColor(r.stem) + '">' + esc(stemLabel(r.stem)) + '</div><div class="row' + (r.highlight ? " hl" : "") + '"><div class="fill" style="background:' + stemColor(r.stem) + '" data-w="' + (r.value / 4.6 * 82).toFixed(1) + '"></div><span class="val" data-l="' + (r.value / 4.6 * 82 + 3).toFixed(1) + '">' + r.value.toFixed(2) + '</span></div><div class="hrs' + (r.highlight ? " hl" : "") + '">' + r.hours + " h</div>";
      }).join("") + '</div><div class="df-claim">✓ Separability follows spectral entanglement more than data presence</div></div></div>' +
      "<div>" + head2(R.listening.title, R.listening.caption) +
      '<div class="df-card"><div class="df-pairs" id="pairs">' + R.listening.criteria.map(function (c) {
        return '<div class="df-pair"><div class="df-pair-cols"><div class="col ours" data-h="' + ((c.ours - 1) / 4 * 100).toFixed(1) + '"><span>' + c.ours.toFixed(2) + '</span></div><div class="col" data-h="' + ((c.baseline - 1) / 4 * 100).toFixed(1) + '"><span>' + c.baseline.toFixed(2) + '</span></div></div><div class="name">' + esc(c.name) + '</div><div class="sd">± ' + c.oursSd.toFixed(2) + " · ± " + c.baselineSd.toFixed(2) + "</div></div>";
      }).join("") + '</div><div class="df-legend"><span><i style="background:var(--df-ours)"></i>DeFormer</span><span><i style="background:var(--df-base)"></i>' + esc(R.listening.baselineName) + "</span></div></div></div>" +
      "</div></section>" +
      (R.controlled ? '<section class="df-section">' + head2(R.controlled.title, R.controlled.caption) + '<div class="df-card">' + ctrlHTML(R.controlled) + "</div></section>" : "") +
      '<section class="df-section">' + head2(R.fourStem.title, R.fourStem.caption) + '<div class="df-card">' + tableHTML(R.fourStem, true) + "</div></section>" +
      "</div>";
    function grow(sel, attr, prop) {
      var root = main.querySelector(sel); if (!root) return;
      onVisible(root, function () {
        root.querySelectorAll("[data-" + attr + "]").forEach(function (e, i) {
          setTimeout(function () { e.style[prop] = e.getAttribute("data-" + attr) + "%"; }, i * 90);
        });
      });
    }
    grow("#hbar-main", "w", "width");
    grow("#hyp", "w", "width");
    grow("#hyp", "l", "left");
    grow("#pairs", "h", "height");
    grow("#ctrl", "w", "width");
    (function () {                            // CI whiskers fade in once the bars have grown
      var root = main.querySelector("#ctrl"); if (!root) return;
      var n = root.querySelectorAll("[data-w]").length;
      onVisible(root, function () { setTimeout(function () { root.classList.add("is-shown"); }, n * 90 + 900); });
    })();
  }
  /* Paired horizontal bars (two runs per row) with 95% CI whiskers; the lower bar of each pair is drawn at half opacity. */
  function ctrlHTML(c) {
    var pc = function (v) { return (Math.max(0, v) / c.max * 100).toFixed(2); };
    var ticks = []; for (var t = 0; t <= c.max; t += 2) ticks.push(t);
    var rows = c.rows.map(function (r, i) {
      var lab = c.labels[r.key] || stemLabel(r.key), sum = !!c.labels[r.key];
      var bars = c.series.map(function (sr, k) {
        var v = r[sr.id], ci = r[sr.id + "CI"], other = r[c.series[1 - k].id], dim = v < other ? " dim" : "";
        return '<div class="bar' + dim + '" style="top:' + (k ? 52 : 6) + '%"><div class="fill" style="background:' + sr.color + '" data-w="' + pc(v) + '"></div>' +
          '<i class="ci" style="left:' + pc(ci[0]) + '%;width:' + (pc(ci[1]) - pc(ci[0])).toFixed(2) + '%"></i></div>';
      }).join("");
      return '<div class="lab' + (sum ? " sum" : "") + (i === 2 ? " sep" : "") + '">' + esc(lab) + '</div>' +
        '<div class="track' + (i === 2 ? " sep" : "") + '">' + bars + '</div>' +
        '<div class="vals' + (i === 2 ? " sep" : "") + '">' + c.series.map(function (sr) { return '<span style="color:' + sr.color + '">' + r[sr.id].toFixed(2) + "</span>"; }).join(" · ") + "</div>";
    }).join("");
    var axis = '<div></div><div class="axis">' + ticks.map(function (t) { return '<span style="left:' + pc(t) + '%">' + t + "</span>"; }).join("") + '</div><div class="axis-unit">cSDR (dB)</div>';
    return '<div class="df-ctrl" id="ctrl" style="--df-ctrl-step:' + (2 / c.max * 100).toFixed(4) + '%">' + rows + axis + "</div>" +
      '<div class="df-legend">' + c.series.map(function (sr) { return '<span><i style="background:' + sr.color + '"></i>' + esc(sr.label) + "</span>"; }).join("") + "</div>" +
      '<div class="df-claim">✓ ' + esc(c.claim) + "</div>" + '<p class="df-note">' + esc(c.note) + "</p>";
  }

  /* ------------------------------------------------------------------ audio */
  function loadingState(key, on, failed) {
    document.querySelectorAll('[data-path="' + key + '"]').forEach(function (e) {
      e.classList.toggle("is-loading", !!on);
      if (failed) { e.classList.add("is-failed"); e.title = "Audio failed to load"; }
    });
  }
  /* One shared <audio> element in the DOM; its src is a relative path, fetched only when
   * it plays. Optionally, window.DEFORMER_SPRITES maps each clip to a segment of one file
   * per example, so switching systems is a seek. Switching sources within an example keeps
   * the playhead, for A/B listening. */
  var Player = (function () {
    var SPR = window.DEFORMER_SPRITES || null;
    var el = document.createElement("audio");
    el.preload = "none"; el.setAttribute("aria-hidden", "true"); el.style.display = "none";
    document.body.appendChild(el);
    var cur = null, bar = null, onChange = [], loop = true, file = null, seg = null, offset = 0, pendingKey = null, needSeek = false, raf = 0;
    function locate(path) {
      var m = /(example_[0-9a-f]+)/.exec(path), sp = SPR && m && SPR[m[1]];
      if (sp && sp.seg[path]) return { file: sp.file, start: sp.seg[path][0], dur: sp.seg[path][1] };
      return { file: path, start: 0, dur: 0 };
    }
    function rel() { return seg ? Math.max(0, el.currentTime - seg.start) : el.currentTime; }
    function len() { return seg && seg.dur ? seg.dur : el.duration; }
    function fmt(t) { return isFinite(t) && t > 0 ? t.toFixed(1) + " s" : "–"; }
    function render() {
      onChange.forEach(function (fn) { fn(cur, !el.paused); });
      if (!bar) return;
      bar.hidden = !cur;
      if (cur) bar.querySelector(".now").innerHTML = "<b>" + esc(cur.title) + "</b> · " + esc(cur.sub);
      bar.querySelector(".pp").textContent = el.paused ? "Play" : "Pause";
    }
    function seekTo(t) { try { el.currentTime = t; } catch (e) {} }
    function tick() {
      raf = 0;
      if (!seg || el.paused) return;
      if (seg.dur && el.currentTime >= seg.start + seg.dur - 0.02) {
        if (loop) seekTo(seg.start); else { el.pause(); seekTo(seg.start); }
      } else if (!seg.dur && el.ended && loop) { seekTo(0); el.play().catch(function () {}); }
      if (bar && cur) {
        var p = len() ? rel() / len() : 0;
        bar.querySelector(".scrub i").style.width = (Math.min(1, p) * 100).toFixed(1) + "%";
        bar.querySelector(".t").textContent = fmt(rel()) + " / " + fmt(len());
      }
      raf = requestAnimationFrame(tick);
    }
    el.addEventListener("play", function () { render(); if (!raf) raf = requestAnimationFrame(tick); });
    el.addEventListener("pause", render);
    el.addEventListener("ended", function () { if (loop && seg) { seekTo(seg.start); el.play().catch(function () {}); } });
    el.addEventListener("loadedmetadata", function () {
      if (pendingKey) { loadingState(pendingKey, false); pendingKey = null; }
      if (needSeek && seg) { seekTo(seg.start + Math.min(offset, (seg.dur || el.duration) - 0.05)); needSeek = false; }
      el.muted = false;
    });
    el.addEventListener("error", function () {
      if (pendingKey && el.getAttribute("src")) { loadingState(pendingKey, false, true); pendingKey = null; el.muted = false; }
    });
    return {
      bindBar: function (b) {
        bar = b;
        b.querySelector(".pp").addEventListener("click", function () { if (!cur) return; el.paused ? el.play().catch(function () {}) : el.pause(); });
        b.querySelector(".scrub").addEventListener("click", function (ev) {
          var r = ev.currentTarget.getBoundingClientRect(), L = len();
          if (L && seg) seekTo(seg.start + (ev.clientX - r.left) / r.width * L);
        });
        var lp = b.querySelector(".lp"); lp.checked = loop;
        lp.addEventListener("change", function () { loop = lp.checked; });
        render();
      },
      onChange: function (fn) { onChange.push(fn); },
      play: function (item) {
        if (!cur || cur.key !== item.key) Track.event("example_play", { example: item.group, clip: item.sub });
        if (cur && cur.key === item.key) { el.paused ? el.play().catch(function () {}) : el.pause(); return; }
        offset = cur && cur.group === item.group ? rel() : 0;
        if (seg && seg.dur && offset >= seg.dur) offset = 0;
        cur = item;
        var loc = locate(item.path);
        seg = loc;
        if (loc.file === file && el.readyState >= 1) {
          seekTo(loc.start + offset);
        } else {
          file = loc.file; needSeek = true; el.muted = true;
          if (pendingKey) loadingState(pendingKey, false);
          pendingKey = item.key; loadingState(item.key, true);
          el.setAttribute("src", asset(loc.file));
        }
        var pr = el.play(); if (pr && pr.catch) pr.catch(function () {});
        render();
      },
      stop: function () { el.pause(); cur = null; onChange = []; bar = null; },
      current: function () { return cur; }
    };
  })();

  /* ------------------------------------------------------------------ examples */
  function renderExamples(main) {
    var E = C.examples;
    var models = X.models.map(function (m) { return m.tag; });
    var counts = {};
    X.examples.forEach(function (ex) { ex.stems.forEach(function (s) { counts[s.slot] = (counts[s.slot] || 0) + 1; }); });
    var filters = ["all"].concat(SLOT_ORDER.filter(function (s) { return counts[s]; }).sort(function (a, b) { return counts[b] - counts[a]; }));
    var state = { filter: "all", shown: 8 };
    main.innerHTML =
      '<div class="df-container">' +
      '<header class="df-page-head"><div class="df-eyebrow">Examples</div><h1 class="df-page-title">Listen to all twelve stems</h1>' +
      '<p class="df-page-lede">' + esc(E.lede) + "</p></header>" +
      '<section class="df-section"><div class="df-ex-toolbar" id="ex-filters" role="tablist"></div>' +
      '<div class="df-ex-list" id="ex-list"></div><div class="df-more"><button class="df-btn" id="ex-more" type="button">Show more</button></div>' +
      '<p class="df-note">' + esc(E.note) + "</p>" +
      '<div class="df-player" id="ex-player" hidden><button class="df-btn pp" type="button">Play</button><div class="now"></div>' +
      '<div class="scrub"><i></i></div><span class="t">–</span><label class="df-loop"><input type="checkbox" class="lp"> loop</label></div>' +
      "</section></div>";
    Player.bindBar(document.getElementById("ex-player"));
    var fbox = document.getElementById("ex-filters");
    fbox.innerHTML = filters.map(function (f) {
      var lab = f === "all" ? "All stems" : stemLabel(f);
      return '<button class="df-chip" role="tab" data-f="' + f + '">' + (f === "all" ? "" : '<span class="sw" style="background:' + stemColor(f) + '"></span>') + esc(lab) +
        ' <span class="c">' + (f === "all" ? X.examples.length : counts[f]) + "</span></button>";
    }).join("");
    fbox.addEventListener("click", function (ev) {
      var b = ev.target.closest("[data-f]"); if (!b) return;
      state.filter = b.getAttribute("data-f"); state.shown = 8; draw();
    });
    document.getElementById("ex-more").addEventListener("click", function () { state.shown += 8; draw(); });
    var list = document.getElementById("ex-list");
    list.addEventListener("click", function (ev) {
      var c = ev.target.closest("[data-path]"); if (!c) return;
      Player.play({ key: c.getAttribute("data-path"), path: c.getAttribute("data-path"), group: c.getAttribute("data-ex"), title: c.getAttribute("data-title"), sub: c.getAttribute("data-sub") });
    });
    Player.onChange(function (cur, playing) {
      list.querySelectorAll(".is-playing").forEach(function (e) { e.classList.remove("is-playing"); });
      if (cur && playing) list.querySelectorAll('[data-path="' + cur.key + '"]').forEach(function (e) { e.classList.add("is-playing"); });
    });
    function draw() {
      fbox.querySelectorAll("[data-f]").forEach(function (b) { b.classList.toggle("is-active", b.getAttribute("data-f") === state.filter); b.setAttribute("aria-selected", b.getAttribute("data-f") === state.filter); });
      var items = X.examples.filter(function (ex) { return state.filter === "all" || ex.slots_present.indexOf(state.filter) >= 0; });
      list.innerHTML = items.slice(0, state.shown).map(function (ex, i) { return exampleCard(ex, i, models); }).join("");
      document.getElementById("ex-more").hidden = items.length <= state.shown;
      var cur = Player.current();
      if (cur) list.querySelectorAll('[data-path="' + cur.key + '"]').forEach(function (e) { e.classList.add("is-playing"); });
    }
    draw();
  }
  var PLAY_ICON = '<svg width="8" height="8" viewBox="0 0 10 10"><path d="M2 1 L9 5 L2 9 z" fill="currentColor"/></svg>';
  function exampleCard(ex, idx, models) {
    var lo = -3, hi = 24;
    var stems = ex.stems.slice().sort(function (a, b) { return SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot); });
    var nice = "Example " + ex.example.replace("example_", "").slice(0, 4);
    var head = '<div class="df-mat-row"><div class="df-mat-h">Stem</div><div class="df-mat-h">Reference</div>' + models.map(function (m) {
      return '<div class="df-mat-h' + (m === "ours" ? " ours" : "") + '">' + esc((C.models[m] || {}).label || m) + "</div>";
    }).join("") + "</div>";
    var rows = stems.map(function (st) {
      var vals = models.map(function (m) { return st.models[m] ? st.models[m].csdr : null; });
      var best = Math.max.apply(null, vals.filter(function (v) { return v != null; }));
      var sub = stemLabel(st.slot);
      return '<div class="df-mat-row"><div class="df-mat-stem"><span class="sw" style="background:' + stemColor(st.slot) + '"></span>' + esc(stemLabel(st.slot)) +
        (st.slot === ex.anchor_slot ? ' <span class="anchor" title="Anchor stem">anchor</span>' : "") + "</div>" +
        cell(st.ref, ex.example, nice, sub + " · reference", "Ref", null, false, false) +
        models.map(function (m, i) {
          var mm = st.models[m]; if (!mm) return '<div class="df-cell">–</div>';
          return cell(mm.audio, ex.example, nice, sub + " · " + ((C.models[m] || {}).label || m), null, mm.csdr, m === "ours", vals[i] === best, lo, hi);
        }).join("") + "</div>";
    }).join("");
    return '<article class="df-card df-ex" data-mix="' + esc(ex.mixture) + '"><div class="df-ex-head"><span class="df-ex-id">' + esc(nice) + "</span>" +
      '<span class="df-ex-meta">' + stems.length + " stems · " + ex.duration_sec + " s · gain " + (ex.gain_db >= 0 ? "+" : "") + ex.gain_db.toFixed(1) + " dB</span>" +
      '<button class="df-mixbtn df-ex-mix" type="button" data-path="' + esc(ex.mixture) + '" data-ex="' + esc(ex.example) + '" data-title="' + esc(nice) + '" data-sub="mixture">' + PLAY_ICON + " Mixture</button></div>" +
      '<div class="df-mat">' + head + rows + "</div></article>";
  }
  function cell(path, ex, title, sub, text, csdr, ours, best, lo, hi) {
    var inner = text != null ? '<span class="sc">' + esc(text) + "</span>" :
      '<span class="sc' + (csdr < 0 ? " neg" : "") + '">' + csdr.toFixed(1) + '</span><span class="df-ex-meta">dB</span><span class="bar" style="width:' + Math.max(2, Math.min(100, (csdr - lo) / (hi - lo) * 100)).toFixed(1) + '%"></span>';
    return '<button class="df-cell' + (ours ? " ours" : "") + (best ? " best" : "") + '" type="button" data-path="' + esc(path) + '" data-ex="' + esc(ex) + '" data-title="' + esc(title) + '" data-sub="' + esc(sub) + '" title="' + esc(sub) + (csdr != null ? " · cSDR " + csdr.toFixed(2) + " dB" : "") + '"><span class="pi">' + PLAY_ICON + "</span>" + inner + "</button>";
  }

  /* ------------------------------------------------------------------ boot */
  shell();
  window.addEventListener("hashchange", function () { if (suppressHash) { suppressHash = false; return; } route(hashPath()); });
  route(hashPath());
})();
