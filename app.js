/* Advanced Spanish Grammar for Translation: exam engine
   Elsa Pérez, PhD · CTIS                                             */
(function () {
  "use strict";
  var C = window.CONFIG, MC = window.EXAM_MC || [], TR = window.EXAM_TR || [];
  var $ = function (id) { return document.getElementById(id); };
  var LS_PREFIX = "ctisGrammar:";
  var S = null, storeKey = null, timerHandle = null, saveHandle = null, warned = {};

  /* ---------- storage (wrapped: storage can be unavailable) ---------- */
  function lsGet(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function save() { if (S && storeKey) lsSet(storeKey, S); }
  function saveSoon() { clearTimeout(saveHandle); saveHandle = setTimeout(save, 300); }

  /* ---------- helpers ---------- */
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function nfc(s) { return s && s.normalize ? s.normalize("NFC") : s; }
  function fmtDate(ms) { return new Date(ms).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "medium" }); }
  function fmtDur(ms) {
    var s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    return (h ? h + ":" : "") + String(m).padStart(h ? 2 : 1, "0") + ":" + String(x).padStart(2, "0");
  }
  function toast(msg, ms) {
    var t = $("toast"); t.textContent = msg; t.hidden = false;
    clearTimeout(toast._h); toast._h = setTimeout(function () { t.hidden = true; }, ms || 3500);
  }
  function show(screen) {
    ["register", "instructions", "exam", "done"].forEach(function (n) { $("screen-" + n).hidden = (n !== screen); });
    window.scrollTo(0, 0);
  }
  function seededOrder(n, seedStr) {           // deterministic per-student option order
    var h = parseInt(window.sha256(seedStr).slice(0, 8), 16) >>> 0, idx = [];
    for (var i = 0; i < n; i++) idx.push(i);
    for (i = n - 1; i > 0; i--) { h = (Math.imul(h, 1103515245) + 12345) >>> 0; var j = h % (i + 1); var t = idx[i]; idx[i] = idx[j]; idx[j] = t; }
    return idx;
  }
  function examActive() { return S && S.startedAt && !S.submitted; }

  /* ---------- branding ---------- */
  $("brandText").textContent = C.brand;
  $("instText").textContent = C.institution;
  $("examTitle").textContent = C.examTitle;
  $("examSubtitle").textContent = C.examSubtitle;
  $("idLabel").textContent = C.idLabel;
  $("regId").placeholder = C.idPlaceholder || "";
  document.title = C.examTitle + " · CTIS";
  $("timeRule").innerHTML = C.timeLimitMinutes
    ? "<strong>Time limit: " + C.timeLimitMinutes + " minutes.</strong> The timer starts when you select <em>Start the test</em> and keeps running if you close the page. When time runs out, the test is submitted automatically."
    : "There is no time limit, but the time you take is recorded.";

  /* ---------- registration ---------- */
  $("regCode").addEventListener("input", function (e) { e.target.value = e.target.value.toUpperCase(); });
  $("registerForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var err = $("regError"); err.textContent = "";
    var name = $("regName").value.trim().replace(/\s+/g, " ");
    var id = $("regId").value.trim().toUpperCase();
    var email = $("regEmail").value.trim().toLowerCase();
    var course = $("regCourse").value.trim();
    var code = $("regCode").value.trim().toUpperCase();
    if (name.split(" ").length < 2) return (err.textContent = "Please enter your first and last name.");
    if (C.idPattern && !new RegExp(C.idPattern).test(id)) return (err.textContent = "Please enter a valid " + C.idLabel + " (e.g., " + C.idPlaceholder + ").");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return (err.textContent = "Please enter a valid email address.");
    if (!$("regHonor").checked) return (err.textContent = "Please accept the honor statement to continue.");
    var codeHash = window.sha256(code);
    if (C.accessCodeHashes.indexOf(codeHash) === -1) return (err.textContent = "That access code is not valid. Check with your instructor.");

    storeKey = LS_PREFIX + codeHash.slice(0, 10) + ":" + id;
    var prev = lsGet(storeKey);
    if (prev && prev.submitted) {
      S = prev;
      if (C.oneAttemptPerBrowser || S.sendStatus !== "sent") return showDone();
    }
    if (prev && !prev.submitted && prev.startedAt) {
      S = prev;
      S.student.name = name; S.student.email = email; S.student.course = course;
      S.integrity.resumes = (S.integrity.resumes || 0) + 1;
      logEvent("Resumed after reload/re-registration");
      save();
      return startExam(true);
    }
    S = {
      v: 1, codeHash: codeHash, student: { name: name, id: id, email: email, course: course },
      createdAt: Date.now(), startedAt: null, part: 0, mc: {}, tr: {},
      integrity: { blurs: 0, hidden: 0, pastes: 0, copies: 0, fsExits: 0, resumes: 0, events: [] },
      submitted: false
    };
    save();
    show("instructions");
  });

  $("startBtn").addEventListener("click", function () {
    S.startedAt = Date.now(); save(); startExam(false);
  });

  /* ---------- exam rendering ---------- */
  var PARTS = [
    { key: "IA", tab: "I-A · MC EN→ES", title: "Part I-A · Multiple choice, English → Spanish",
      desc: "Choose the Spanish sentence that best renders the English sentence according to standard norms.",
      type: "mc", items: MC.filter(function (q) { return q.dir === "EN→ES"; }) },
    { key: "IB", tab: "I-B · MC ES→EN", title: "Part I-B · Multiple choice, Spanish → English",
      desc: "Choose the English sentence that most accurately renders the Spanish sentence.",
      type: "mc", items: MC.filter(function (q) { return q.dir === "ES→EN"; }) },
    { key: "IIA", tab: "II-A · Translation EN→ES", title: "Part II-A · Translation, English → Spanish",
      desc: "Translate each sentence into Spanish. Write complete sentences with correct accents and punctuation. No outside help of any kind.",
      type: "tr", items: TR.filter(function (q) { return q.target === "es"; }) },
    { key: "IIB", tab: "II-B · Translation ES→EN", title: "Part II-B · Translation, Spanish → English",
      desc: "Translate each sentence into natural, accurate English. No outside help of any kind.",
      type: "tr", items: TR.filter(function (q) { return q.target === "en"; }) }
  ];
  var ACCENTS = ["á", "é", "í", "ó", "ú", "ü", "ñ", "Á", "É", "Í", "Ó", "Ú", "Ü", "Ñ", "¿", "¡", "«", "»"];

  function renderExam() {
    var tabs = $("partTabs"), box = $("partContainer");
    tabs.innerHTML = ""; box.innerHTML = "";
    PARTS.forEach(function (p, pi) {
      var b = document.createElement("button");
      b.type = "button"; b.dataset.part = pi;
      b.innerHTML = esc(p.tab) + '<span class="count" id="cnt-' + p.key + '"></span>';
      b.addEventListener("click", function () { goPart(pi); });
      tabs.appendChild(b);

      var sec = document.createElement("section");
      sec.id = "part-" + pi; sec.className = "part"; sec.hidden = true;
      var html = '<div class="part-head"><h2>' + esc(p.title) + "</h2><p>" + esc(p.desc) + "</p></div>";
      p.items.forEach(function (q) {
        if (p.type === "mc") {
          var order = seededOrder(q.options.length, S.student.id + "|" + q.id);
          html += '<div class="q" id="q-' + q.id + '"><div class="q-head"><span class="q-num">' + q.n + '.</span>' +
            '<span class="q-prompt">' + esc(q.prompt) + '</span><span class="q-dir">' + q.dir + "</span></div>" +
            '<div class="options" role="radiogroup" aria-label="Item ' + q.n + '">';
          order.forEach(function (oi, pos) {
            var sel = S.mc[q.id] === oi;
            html += '<label class="option' + (sel ? " selected" : "") + '"><input type="radio" name="' + q.id + '" value="' + oi + '"' + (sel ? " checked" : "") + ">" +
              '<span class="letter">' + "ABCD"[pos] + ".</span><span>" + esc(q.options[oi]) + "</span></label>";
          });
          html += "</div></div>";
        } else {
          var val = S.tr[q.id] || "";
          html += '<div class="q" id="q-' + q.id + '"><div class="q-head"><span class="q-num">' + q.n + '.</span>' +
            '<span class="q-prompt">' + esc(q.prompt) + '</span><span class="q-dir">' + q.dir + "</span></div>" +
            '<div class="tr-wrap"><div class="target-lang">Your translation into ' + (q.target === "es" ? "Spanish" : "English") + "</div>" +
            '<textarea class="tr" data-id="' + q.id + '" lang="' + q.target + '" rows="3" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off" ' +
            'data-gramm="false" data-gramm_editor="false" data-enable-grammarly="false" data-lt-active="false" aria-label="Translation for item ' + q.n + '">' + esc(val) + "</textarea>";
          if (q.target === "es") {
            html += '<div class="accents" aria-label="Spanish characters">' + ACCENTS.map(function (a) {
              return '<button type="button" tabindex="-1" data-ch="' + a + '">' + a + "</button>";
            }).join("") + "</div>";
          }
          html += "</div></div>";
        }
      });
      sec.innerHTML = html;
      box.appendChild(sec);
    });

    box.addEventListener("change", function (e) {
      var t = e.target;
      if (t.type === "radio" && examActive()) {
        S.mc[t.name] = parseInt(t.value, 10);
        var q = $("q-" + t.name);
        q.querySelectorAll(".option").forEach(function (o) { o.classList.toggle("selected", o.querySelector("input").checked); });
        saveSoon(); updateProgress();
      }
    });
    box.addEventListener("input", function (e) {
      if (e.target.classList.contains("tr") && examActive()) {
        S.tr[e.target.dataset.id] = e.target.value; saveSoon(); updateProgress();
      }
    });
    box.addEventListener("mousedown", function (e) {        // accent buttons keep textarea focus
      if (e.target.dataset && e.target.dataset.ch) e.preventDefault();
    });
    box.addEventListener("click", function (e) {
      var ch = e.target.dataset && e.target.dataset.ch;
      if (!ch || !examActive()) return;
      var ta = e.target.closest(".tr-wrap").querySelector("textarea");
      var s = ta.selectionStart, en = ta.selectionEnd;
      ta.value = ta.value.slice(0, s) + ch + ta.value.slice(en);
      ta.selectionStart = ta.selectionEnd = s + ch.length; ta.focus();
      S.tr[ta.dataset.id] = ta.value; saveSoon(); updateProgress();
    });
  }

  function goPart(i) {
    S.part = Math.max(0, Math.min(PARTS.length - 1, i)); save();
    PARTS.forEach(function (_, pi) { $("part-" + pi).hidden = pi !== S.part; });
    document.querySelectorAll("#partTabs button").forEach(function (b) { b.classList.toggle("active", +b.dataset.part === S.part); });
    $("prevBtn").disabled = S.part === 0;
    $("nextBtn").disabled = S.part === PARTS.length - 1;
    window.scrollTo(0, 0);
  }

  function answeredIn(p) {
    return p.items.filter(function (q) { return p.type === "mc" ? S.mc[q.id] != null : (S.tr[q.id] || "").trim().length > 0; }).length;
  }
  function updateProgress() {
    var total = 0, done = 0;
    PARTS.forEach(function (p) {
      var a = answeredIn(p); total += p.items.length; done += a;
      var c = $("cnt-" + p.key); if (c) c.textContent = a + "/" + p.items.length;
      p.items.forEach(function (q) {
        var el = $("q-" + q.id); if (el) el.classList.toggle("answered", p.type === "mc" ? S.mc[q.id] != null : !!(S.tr[q.id] || "").trim());
      });
    });
    $("progressBar").style.width = (100 * done / total) + "%";
    $("progressText").textContent = done + " of " + total + " items answered";
  }

  /* ---------- timer ---------- */
  function deadline() { return C.timeLimitMinutes ? S.startedAt + C.timeLimitMinutes * 60000 : null; }
  function tick() {
    if (!examActive()) return;
    var t = $("timer");
    if (!deadline()) { t.textContent = "Elapsed " + fmtDur(Date.now() - S.startedAt); return; }
    var left = deadline() - Date.now();
    if (left <= 0) { t.textContent = "0:00"; return submit("time expired"); }
    t.textContent = fmtDur(left);
    t.classList.toggle("low", left < 5 * 60000);
    [10, 5, 1].forEach(function (m) {
      if (left < m * 60000 && !warned[m]) { warned[m] = true; toast(m + (m === 1 ? " minute" : " minutes") + " left.", 5000); }
    });
  }

  function startExam(resumed) {
    renderExam();
    show("exam");
    $("statusBar").hidden = false;
    $("whoText").textContent = S.student.name + " · " + S.student.id;
    goPart(S.part || 0);
    updateProgress();
    if (deadline() && Date.now() >= deadline()) return submit("time expired");
    tick(); clearInterval(timerHandle); timerHandle = setInterval(tick, 1000);
    if (C.requestFullscreen) enterFullscreen();
    if (resumed) toast("Welcome back. Your saved answers have been restored.", 4500);
  }

  $("prevBtn").addEventListener("click", function () { goPart(S.part - 1); });
  $("nextBtn").addEventListener("click", function () { goPart(S.part + 1); });

  /* ---------- integrity monitoring ---------- */
  function logEvent(what) {
    if (!S) return;
    S.integrity.events.push({ t: Date.now(), e: what });
    if (S.integrity.events.length > 200) S.integrity.events.shift();
    saveSoon();
  }
  function enterFullscreen() {
    var el = document.documentElement;
    try { var p = (el.requestFullscreen || el.webkitRequestFullscreen || function () {}).call(el); if (p && p.catch) p.catch(function () {}); } catch (e) {}
  }
  document.addEventListener("visibilitychange", function () {
    if (examActive() && document.hidden) { S.integrity.hidden++; logEvent("Tab hidden / switched away"); }
  });
  window.addEventListener("blur", function () {
    if (examActive()) { S.integrity.blurs++; logEvent("Exam window lost focus"); }
  });
  document.addEventListener("fullscreenchange", function () {
    if (examActive() && C.requestFullscreen && !document.fullscreenElement) {
      S.integrity.fsExits++; logEvent("Exited full screen");
      toast("Full screen exited. This has been recorded. Click anywhere in the test to return.", 5000);
      document.addEventListener("click", function once() { if (examActive()) enterFullscreen(); }, { once: true });
    }
  });
  function blockPaste(e) {
    if (!examActive() || !C.blockPaste) return;
    if (e.target && e.target.classList && e.target.classList.contains("tr")) {
      e.preventDefault(); S.integrity.pastes++; logEvent("Paste attempt blocked");
      toast("Pasting is not allowed in this test. The attempt has been recorded.");
    }
  }
  document.addEventListener("paste", blockPaste, true);
  document.addEventListener("drop", function (e) { if (examActive()) { e.preventDefault(); S.integrity.pastes++; logEvent("Drop attempt blocked"); } }, true);
  document.addEventListener("beforeinput", function (e) {
    if (examActive() && C.blockPaste && /insertFromPaste|insertFromDrop|insertReplacementText/.test(e.inputType || "")) {
      e.preventDefault(); if (e.inputType !== "insertReplacementText") { S.integrity.pastes++; logEvent("Paste attempt blocked"); }
    }
  }, true);
  ["copy", "cut"].forEach(function (ev) {
    document.addEventListener(ev, function (e) {
      if (!examActive()) return;
      e.preventDefault(); S.integrity.copies++; logEvent("Copy/cut attempt blocked");
    }, true);
  });
  document.addEventListener("contextmenu", function (e) { if (examActive()) e.preventDefault(); });
  window.addEventListener("beforeunload", function (e) {
    if (examActive()) { save(); e.preventDefault(); e.returnValue = ""; }
  });

  /* ---------- grading ---------- */
  function grade() {
    var rows = [], a = 0, b = 0;
    MC.forEach(function (q) {
      var idx = S.mc[q.id], chosen = idx != null ? q.options[idx] : null;
      var ok = chosen != null && window.sha256(C.keySalt + "|" + q.id + "|" + nfc(chosen)).slice(0, 16) === q.k;
      if (ok) { if (q.dir === "EN→ES") a++; else b++; }
      rows.push({ n: q.n, dir: q.dir, prompt: q.prompt, chosen: chosen, letter: idx != null ? "ABCD"[idx] : "-", ok: ok, topic: q.topic });
    });
    return { rows: rows, enes: a, esen: b, total: a + b,
      nEnes: MC.filter(function (q) { return q.dir === "EN→ES"; }).length,
      nEsen: MC.filter(function (q) { return q.dir === "ES→EN"; }).length };
  }

  /* ---------- report ---------- */
  function buildReport(g) {
    var st = S.student, I = S.integrity, dur = fmtDur(S.submittedAt - S.startedAt);
    var pct = Math.round(100 * g.total / (g.nEnes + g.nEsen));
    var missed = g.rows.filter(function (r) { return !r.ok; });
    var trAnswered = TR.filter(function (q) { return (S.tr[q.id] || "").trim(); }).length;
    var integrityLine = "Window focus lost: " + I.blurs + " · Tab hidden: " + I.hidden + " · Paste/drop attempts: " + I.pastes +
      " · Copy attempts: " + I.copies + " · Full-screen exits: " + I.fsExits + " · Resumes: " + I.resumes;

    var fields = {
      _subject: "Grammar test: " + st.name + " (" + st.id + "): Part I " + g.total + "/50",
      _template: "table",
      _captcha: "false",
      "Student": st.name,
      "A-number": st.id,
      "Student email": st.email,
      "Course / section": st.course || "-",
      "Started": fmtDate(S.startedAt),
      "Submitted": fmtDate(S.submittedAt) + " (" + S.submitReason + ")",
      "Time used": dur + (C.timeLimitMinutes ? " of " + C.timeLimitMinutes + " min" : ""),
      "PART I-A score (MC EN→ES)": g.enes + " / " + g.nEnes,
      "PART I-B score (MC ES→EN)": g.esen + " / " + g.nEsen,
      "PART I total": g.total + " / 50 (" + pct + "%)",
      "PART II": trAnswered + " of 20 translations answered. Pending instructor grading.",
      "Integrity log": integrityLine,
      "Items missed in Part I": missed.length ? missed.map(function (r) { return "#" + r.n + " (" + r.topic + ")" + (r.chosen ? "" : " [blank]"); }).join(" · ") : "None"
    };
    g.rows.forEach(function (r) {
      fields["MC " + String(r.n).padStart(2, "0")] = (r.ok ? "✔ " : "✘ ") + (r.chosen ? r.letter + ". " + r.chosen : "(no answer)");
    });
    TR.forEach(function (q) {
      fields["TR " + String(q.n).padStart(2, "0") + " " + q.dir] = "SOURCE: " + q.prompt + "  ▸  STUDENT: " + ((S.tr[q.id] || "").trim() || "(no answer)");
    });
    if (I.events.length) {
      fields["Event timeline"] = I.events.slice(-40).map(function (ev) { return new Date(ev.t).toLocaleTimeString("en-US") + " " + ev.e; }).join(" · ");
    }

    // HTML version (used by the Apps Script option)
    var h = '<div style="font-family:Arial,sans-serif;font-size:14px;color:#1d232b">' +
      '<h2 style="color:#0f2439;font-family:Georgia,serif">' + esc(C.examTitle) + "</h2>" +
      '<table cellpadding="5" style="border-collapse:collapse">';
    ["Student", "A-number", "Student email", "Course / section", "Started", "Submitted", "Time used",
      "PART I-A score (MC EN→ES)", "PART I-B score (MC ES→EN)", "PART I total", "PART II", "Integrity log", "Items missed in Part I"].forEach(function (k) {
      h += '<tr><td style="border-bottom:1px solid #ddd"><b>' + esc(k) + '</b></td><td style="border-bottom:1px solid #ddd">' + esc(fields[k]) + "</td></tr>";
    });
    h += "</table><h3 style=\"color:#0f2439\">Part I answers</h3><table cellpadding=\"4\" style=\"border-collapse:collapse\">";
    g.rows.forEach(function (r) {
      h += '<tr><td style="vertical-align:top;color:' + (r.ok ? "#2f6b3a" : "#9a3b1f") + '"><b>' + r.n + ". " + (r.ok ? "✔" : "✘") +
        '</b></td><td style="border-bottom:1px solid #eee">' + esc(r.prompt) + "<br><i>" + esc(r.chosen || "(no answer)") + '</i><br><span style="color:#777;font-size:12px">' + esc(r.topic) + "</span></td></tr>";
    });
    h += "</table><h3 style=\"color:#0f2439\">Part II translations</h3>";
    TR.forEach(function (q) {
      h += '<p style="margin:0 0 14px"><b>' + q.n + ". " + q.dir + "</b> " + esc(q.prompt) + '<br><span style="background:#f3f5f8;display:block;padding:6px 8px;margin-top:4px">' +
        esc((S.tr[q.id] || "").trim() || "(no answer)").replace(/\n/g, "<br>") + "</span></p>";
    });
    h += "</div>";
    return { fields: fields, html: h, subject: fields._subject };
  }

  /* ---------- sending ---------- */
  function sendFormsubmit(rep) {
    return fetch(C.formsubmitEndpoint, {
      method: "POST", headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify(rep.fields)
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok || String(j.success) === "false") throw new Error(j.message || ("HTTP " + r.status));
        return "sent";
      });
    });
  }
  function sendAppsScript(rep) {
    var body = JSON.stringify({ to: C.reportEmail, subject: rep.subject, html: rep.html, fields: rep.fields });
    return fetch(C.appsScriptUrl, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: body })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (!j.ok) throw new Error(j.error || "Apps Script error"); return "sent"; })
      .catch(function () {   // CORS can hide a successful response; retry blind
        return fetch(C.appsScriptUrl, { method: "POST", mode: "no-cors", body: body }).then(function () { return "sent"; });
      });
  }
  function sendReport() {
    var rep = S.report, jobs = [];
    if ((C.submitMode === "formsubmit" || C.submitMode === "both") && C.formsubmitEndpoint) jobs.push(sendFormsubmit(rep));
    if ((C.submitMode === "appsscript" || C.submitMode === "both") && C.appsScriptUrl) jobs.push(sendAppsScript(rep));
    if (!jobs.length) return Promise.reject(new Error("No submission method configured."));
    return Promise.allSettled(jobs).then(function (res) {
      var ok = res.some(function (r) { return r.status === "fulfilled"; });
      if (!ok) throw res[0].reason;
      return "sent";
    });
  }

  /* ---------- submission ---------- */
  $("submitBtn").addEventListener("click", function () {
    var blank = 0; PARTS.forEach(function (p) { blank += p.items.length - answeredIn(p); });
    $("confirmText").textContent = blank
      ? "You have " + blank + " unanswered item" + (blank === 1 ? "" : "s") + ". Once you submit, you cannot change your answers."
      : "All items are answered. Once you submit, you cannot change your answers.";
    $("confirmModal").hidden = false;
  });
  $("confirmCancel").addEventListener("click", function () { $("confirmModal").hidden = true; });
  $("confirmOk").addEventListener("click", function () { $("confirmModal").hidden = true; submit("submitted by student"); });

  function submit(reason) {
    if (!S || S.submitted) return;
    // capture any text not yet saved
    document.querySelectorAll("textarea.tr").forEach(function (ta) { S.tr[ta.dataset.id] = ta.value; });
    S.submitted = true; S.submittedAt = Date.now(); S.submitReason = reason;
    clearInterval(timerHandle);
    var g = grade();
    S.result = { enes: g.enes, esen: g.esen, total: g.total };
    S.report = buildReport(g);
    S.sendStatus = "sending";
    save();
    try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {}
    showDone();
    attemptSend();
  }

  function attemptSend() {
    S.sendStatus = "sending"; save(); renderDone();
    sendReport().then(function () { S.sendStatus = "sent"; S.sentAt = Date.now(); })
      .catch(function (err) { S.sendStatus = "failed"; S.sendError = String(err && err.message || err); })
      .then(function () { save(); renderDone(); });
  }

  function showDone() {
    $("statusBar").hidden = false;
    $("whoText").textContent = S.student.name + " · " + S.student.id;
    $("timer").textContent = "Submitted";
    $("timer").classList.remove("low");
    show("done"); renderDone();
  }

  function renderDone() {
    var body = $("doneBody"), html = "";
    html += "<p><strong>" + esc(S.student.name) + "</strong> · " + esc(S.student.id) + "<br>Submitted " + esc(fmtDate(S.submittedAt)) +
      (S.submitReason === "time expired" ? " (time expired)" : "") + "</p>";
    if (S.sendStatus === "sending") html += "<p>Sending your answers to your instructor…</p>";
    if (S.sendStatus === "sent") html += '<p class="ok">Your answers were sent to your instructor.</p><p>You may close this page.</p>';
    if (S.sendStatus === "failed") {
      html += '<div class="notice"><p><strong>Your answers could not be sent.</strong> They are safely saved on this computer.</p>' +
        "<p>Check your internet connection and select <em>Try sending again</em>. If it still fails, download your receipt and email it to " +
        '<a href="mailto:' + esc(C.reportEmail) + '">' + esc(C.reportEmail) + "</a>.</p>" +
        '<p style="font-size:.85rem;color:#5b6672">Error: ' + esc(S.sendError || "unknown") + "</p></div>";
    }
    if (C.showScoreToStudent && S.result) {
      html += "<p>Part I (multiple choice): <strong>" + S.result.total + " / 50</strong>. Part II will be graded by your instructor.</p>";
    }
    body.innerHTML = html;
    $("retryBtn").hidden = S.sendStatus !== "failed";
  }
  $("retryBtn").addEventListener("click", attemptSend);

  $("receiptBtn").addEventListener("click", function () {
    var L = [C.examTitle, C.brand, "", "Student: " + S.student.name, C.idLabel + ": " + S.student.id, "Email: " + S.student.email,
      "Course/section: " + (S.student.course || "-"), "Started: " + fmtDate(S.startedAt), "Submitted: " + fmtDate(S.submittedAt), "",
      "PART I (multiple choice), selected answers"];
    MC.forEach(function (q) { var i = S.mc[q.id]; L.push(q.n + ". " + (i != null ? q.options[i] : "(no answer)")); });
    L.push("", "PART II (translation)");
    TR.forEach(function (q) { L.push(q.n + ". [" + q.dir + "] " + q.prompt, "   → " + ((S.tr[q.id] || "").trim() || "(no answer)"), ""); });
    L.push("Receipt code: " + window.sha256(JSON.stringify([S.student.id, S.submittedAt, S.mc, S.tr])).slice(0, 12).toUpperCase());
    var blob = new Blob([L.join("\r\n")], { type: "text/plain;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "Grammar test receipt " + S.student.id + ".txt";
    document.body.appendChild(a); a.click(); a.remove();
  });

})();
