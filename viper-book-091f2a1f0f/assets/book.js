(function () {
  "use strict";
  var root = document.documentElement;
  var body = document.body;
  var chapter = body.dataset.chapter;

  // ---------- math ----------
  if (window.katex) {
    document.querySelectorAll(".math-inline, .math-block").forEach(function (el) {
      var tex = el.textContent;
      try {
        katex.render(tex, el, { displayMode: el.classList.contains("math-block"), throwOnError: false, strict: "ignore" });
      } catch (e) {
        el.classList.add("math-err");
        el.textContent = tex;
      }
    });
  }

  // ---------- mermaid ----------
  function renderMermaid() {
    if (!window.mermaid) return;
    var nodes = document.querySelectorAll("pre.mermaid");
    if (!nodes.length) return;
    nodes.forEach(function (el) {
      if (!el.dataset.src) el.dataset.src = el.textContent;
      el.removeAttribute("data-processed");
      el.textContent = el.dataset.src;
    });
    var dark = root.dataset.theme === "dark";
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      theme: dark ? "dark" : "neutral",
      fontFamily: '-apple-system, "PingFang SC", "Hiragino Sans GB", sans-serif',
      flowchart: { useMaxWidth: false, htmlLabels: true },
      sequence: { useMaxWidth: false },
    });
    mermaid.run({ nodes: nodes, suppressErrors: true }).then(markWide, markWide);
  }
  function markWide() {
    document.querySelectorAll(".mermaid-wrap").forEach(function (fig) {
      var old = fig.querySelector(".zoom-hint");
      if (old) old.remove();
      var svg = fig.querySelector("svg");
      if (!svg) return;
      var vb = (svg.getAttribute("viewBox") || "").split(/\s+/).map(Number);
      var natural = vb.length === 4 ? vb[2] : 0;
      if (natural > fig.clientWidth * 1.15) {
        var hint = document.createElement("div");
        hint.className = "zoom-hint";
        hint.textContent = "⤢ 图较宽（原图 " + Math.round(natural) + " × " + Math.round(vb[3]) + "），点击放大看原始尺寸";
        fig.appendChild(hint);
      }
    });
  }
  renderMermaid();

  document.querySelectorAll(".mermaid-wrap").forEach(function (f) { f.title = "点击放大"; });
  var zoom = document.createElement("div");
  zoom.id = "zoom";
  zoom.hidden = true;
  zoom.setAttribute("role", "dialog");
  zoom.setAttribute("aria-label", "放大的流程图");
  body.appendChild(zoom);
  document.addEventListener("click", function (e) {
    var fig = e.target.closest(".mermaid-wrap");
    if (fig && !zoom.contains(fig)) {
      var svg = fig.querySelector("svg");
      if (!svg) return;
      var copy = svg.cloneNode(true);
      var vb = (copy.getAttribute("viewBox") || "").split(/\s+/).map(Number);
      var natural = vb.length === 4 && vb[2] > 0 ? vb[2] : svg.getBoundingClientRect().width;
      copy.removeAttribute("style");
      copy.removeAttribute("width");
      copy.removeAttribute("height");
      zoom.innerHTML =
        '<div class="zoom-bar"><button type="button" class="icon" data-z="fit">缩小看全貌</button>' +
        '<button type="button" class="icon" data-z="real">原始大小</button>' +
        '<span>拖动滚动条或用触控板移动；按 Esc 或点“关闭”退出</span>' +
        '<button type="button" class="icon" data-z="close">关闭</button></div>';
      var box = document.createElement("div");
      box.className = "zoom-box";
      box.appendChild(copy);
      zoom.appendChild(box);
      var setMode = function (mode) {
        var fitW = box.clientWidth - 48;
        copy.style.width = (mode === "fit" ? Math.min(natural, fitW) : Math.max(natural, Math.min(fitW, natural * 1.4))) + "px";
        box.classList.toggle("real", mode !== "fit");
      };
      zoom.hidden = false;
      setMode(natural > box.clientWidth * 1.3 ? "real" : "fit");
      zoom.onclick = function (ev) {
        var b = ev.target.closest("[data-z]");
        if (!b) return;
        if (b.dataset.z === "close") zoom.hidden = true;
        else setMode(b.dataset.z);
      };
      return;
    }
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") zoom.hidden = true; });

  // ---------- theme & font size ----------
  var themeBtn = document.getElementById("theme");
  if (themeBtn) themeBtn.addEventListener("click", function () {
    var next = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    localStorage.setItem("vb-theme", next);
    renderMermaid();
  });
  function setFs(delta) {
    var fs = Math.min(22, Math.max(14, parseInt(localStorage.getItem("vb-fs") || "17", 10) + delta));
    localStorage.setItem("vb-fs", String(fs));
    root.style.setProperty("--fs", fs + "px");
  }
  var up = document.getElementById("fs-up"), down = document.getElementById("fs-down");
  if (up) up.addEventListener("click", function () { setFs(1); });
  if (down) down.addEventListener("click", function () { setFs(-1); });

  // ---------- mobile sidebar ----------
  var menu = document.getElementById("menu");
  if (menu) menu.addEventListener("click", function () { body.classList.toggle("side-open"); });
  var sidebar = document.getElementById("sidebar");
  if (sidebar) sidebar.addEventListener("click", function (e) {
    if (e.target.closest("a") && window.innerWidth <= 960) body.classList.remove("side-open");
  });

  // ---------- copy buttons ----------
  document.querySelectorAll(".code .copy").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var code = btn.closest(".code").querySelector("pre").innerText;
      navigator.clipboard.writeText(code).then(function () {
        btn.textContent = "已复制";
        setTimeout(function () { btn.textContent = "复制"; }, 1200);
      });
    });
  });

  // ---------- progress, scrollspy, resume ----------
  var bar = document.getElementById("progress");
  var heads = Array.prototype.slice.call(document.querySelectorAll(".doc h2[id], .doc h3[id]"));
  var links = {};
  document.querySelectorAll("[data-target]").forEach(function (a) {
    (links[a.dataset.target] = links[a.dataset.target] || []).push(a);
  });
  var h2ids = {};
  heads.forEach(function (h) { if (h.tagName === "H2") h2ids[h.id] = true; });
  var lastOn = [];
  var saveTimer = null;
  function onScroll() {
    var doc = document.documentElement;
    var max = doc.scrollHeight - doc.clientHeight;
    if (bar) bar.style.width = (max > 0 ? (doc.scrollTop / max) * 100 : 0) + "%";
    var y = doc.scrollTop + 90;
    var cur = null, curH2 = null;
    for (var i = 0; i < heads.length; i++) {
      if (heads[i].offsetTop <= y) {
        cur = heads[i];
        if (heads[i].tagName === "H2") curH2 = heads[i];
      } else break;
    }
    lastOn.forEach(function (a) { a.classList.remove("on"); });
    lastOn = [];
    [cur, curH2].forEach(function (h) {
      if (h && links[h.id]) links[h.id].forEach(function (a) { a.classList.add("on"); lastOn.push(a); });
    });
    var tocOn = document.querySelector("#toc a.on");
    if (tocOn) {
      var toc = document.getElementById("toc");
      var r = tocOn.getBoundingClientRect();
      if (r.top < 80 || r.bottom > window.innerHeight - 20) toc.scrollTop += r.top - window.innerHeight / 2;
    }
    if (chapter && chapter !== "index") {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(function () {
        localStorage.setItem("vb-last", JSON.stringify({ f: location.pathname.split("/").pop(), y: doc.scrollTop, t: document.title }));
      }, 300);
    }
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
  var activeSide = document.querySelector(".side-list > li.active");
  if (activeSide && sidebar) sidebar.scrollTop = activeSide.offsetTop - 80;

  function flash() {
    if (!location.hash) return;
    var el = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (!el) return;
    el.classList.remove("flash");
    void el.offsetWidth;
    el.classList.add("flash");
  }
  window.addEventListener("hashchange", flash);
  setTimeout(flash, 200);

  if (chapter === "index") {
    var last = null;
    try { last = JSON.parse(localStorage.getItem("vb-last") || "null"); } catch (e) {}
    var resume = document.getElementById("resume");
    if (last && last.f && resume) {
      resume.hidden = false;
      resume.href = last.f + "#resume";
      resume.textContent = "继续阅读：" + (last.t || "").split(" · ")[0];
    }
  } else if (location.hash === "#resume") {
    try {
      var saved = JSON.parse(localStorage.getItem("vb-last") || "null");
      if (saved && saved.f === location.pathname.split("/").pop()) {
        history.replaceState(null, "", location.pathname);
        setTimeout(function () { window.scrollTo(0, saved.y); }, 300);
      }
    } catch (e) {}
  }

  // ---------- keyboard ----------
  var q = document.getElementById("q");
  document.addEventListener("keydown", function (e) {
    var typing = /INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || "");
    if (e.key === "/" && !typing) { e.preventDefault(); if (q) q.focus(); return; }
    if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "ArrowLeft" && body.dataset.prev) location.href = body.dataset.prev;
    if (e.key === "ArrowRight" && body.dataset.next) location.href = body.dataset.next;
  });

  // ---------- search ----------
  var results = document.getElementById("results");
  var loading = false;
  function loadIndex(cb) {
    if (window.BOOK_INDEX) return cb();
    if (loading) return;
    loading = true;
    results.hidden = false;
    results.innerHTML = '<div class="r-head">正在载入全书索引…</div>';
    var s = document.createElement("script");
    s.src = "assets/search-index.js";
    s.onload = function () { loading = false; cb(); };
    document.head.appendChild(s);
  }
  function esc(s) {
    return s.replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  }
  function mark(text, terms) {
    var out = esc(text);
    terms.forEach(function (t) {
      if (!t) return;
      var re = new RegExp(esc(t).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
      out = out.replace(re, function (m) { return "<mark>" + m + "</mark>"; });
    });
    return out;
  }
  var sel = -1;
  function search() {
    var raw = q.value.trim();
    if (!raw) { results.hidden = true; return; }
    loadIndex(function () {
      var terms = raw.toLowerCase().split(/\s+/).filter(Boolean);
      var hits = [];
      var idx = window.BOOK_INDEX;
      for (var i = 0; i < idx.length; i++) {
        var e = idx[i];
        var t = e.t.toLowerCase(), x = e.x.toLowerCase();
        var score = 0, ok = true;
        for (var j = 0; j < terms.length; j++) {
          var term = terms[j];
          var inT = t.indexOf(term) >= 0;
          var pos = x.indexOf(term);
          if (!inT && pos < 0) { ok = false; break; }
          if (inT) score += 20 + (t === term ? 30 : 0);
          if (pos >= 0) {
            var n = 0, p = pos;
            while (p >= 0 && n < 20) { n++; p = x.indexOf(term, p + term.length); }
            score += n;
          }
        }
        if (ok) hits.push({ e: e, s: score });
      }
      hits.sort(function (a, b) { return b.s - a.s; });
      var shown = hits.slice(0, 60);
      var html = '<div class="r-head">共 ' + hits.length + " 处" + (hits.length > 60 ? "，显示前 60 处" : "") + "（↑↓ 选择，回车打开，Esc 关闭）</div>";
      shown.forEach(function (h) {
        var e = h.e;
        var x = e.x, lx = x.toLowerCase(), first = -1;
        terms.forEach(function (term) { var p = lx.indexOf(term); if (p >= 0 && (first < 0 || p < first)) first = p; });
        var start = Math.max(0, first - 50);
        var snip = (start > 0 ? "…" : "") + x.slice(start, start + 160) + (x.length > start + 160 ? "…" : "");
        var href = e.f + (e.i ? "#" + e.i : "");
        html += '<a href="' + href + '"><div class="r-ch">' + esc(e.c) + '</div><div class="r-t">' + mark(e.t, terms) +
          '</div><div class="r-x">' + mark(snip, terms) + "</div></a>";
      });
      if (!hits.length) html += '<div class="r-head">没有找到，换个词试试（多个词用空格隔开，全部命中才算）</div>';
      results.innerHTML = html;
      results.hidden = false;
      sel = -1;
    });
  }
  if (q && results) {
    var timer = null;
    q.addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(search, 120); });
    q.addEventListener("focus", function () { if (q.value.trim()) search(); else loadIndex(function () { results.hidden = true; }); });
    q.addEventListener("keydown", function (e) {
      var items = results.querySelectorAll("a");
      if (e.key === "Escape") { results.hidden = true; q.blur(); return; }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!items.length) return;
        sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
        items.forEach(function (a, i) { a.classList.toggle("sel", i === sel); });
        items[sel].scrollIntoView({ block: "nearest" });
      }
      if (e.key === "Enter" && items.length) { location.href = items[Math.max(sel, 0)].getAttribute("href"); results.hidden = true; }
    });
    document.addEventListener("click", function (e) {
      if (!results.contains(e.target) && e.target !== q) results.hidden = true;
      if (results.contains(e.target) && e.target.closest("a")) results.hidden = true;
    });
  }

  // ---------- function index filter ----------
  var ff = document.getElementById("fn-filter");
  if (ff) ff.addEventListener("input", function () {
    var v = ff.value.trim().toLowerCase();
    document.querySelectorAll(".fn-list li").forEach(function (li) {
      li.hidden = v && li.dataset.k.indexOf(v) < 0;
    });
    document.querySelectorAll(".doc h2").forEach(function (h) {
      var ul = h.nextElementSibling;
      if (ul && ul.classList.contains("fn-list")) h.hidden = !ul.querySelector("li:not([hidden])");
    });
  });
})();
