// Console core for an agent's page. Shipped with the console skill and put into the page each time
// the skill renders it; it is not part of the template, so do not edit it in a published page.
// It expects these elements: #who #back #back-hint #link #talk #composer #draft #send #note
// and this data: collection "messages" {role, text, at, code, replyTo, delivery, detail, wokenBy},
// document "control/thread" {threadId}, and the doorbell comment "Chat: message <code> is waiting ...".
(function () {
  var NAME = String((window.CONSOLE_AGENT || {}).name || "Agent");   // set by the skill when it renders the page
  var $ = function (id) { return document.getElementById(id); };
  var db = null, comments = null;
  var messages = [];      // rows of the messages collection, oldest first
  var threadId = null;    // the standing comment thread that rings the agent
  var canRing = false;
  var ticker = null;
  var EMPTY = "Nothing said yet. Type below and press Send. " + NAME + " is woken by each message and answers here, usually within a minute.";

  function code() { return Math.random().toString(36).slice(2, 8); }
  function errText(e) { return e && (e.code || e.message) ? [e.code, e.message].filter(Boolean).join(": ") : String(e); }
  function clock(ms) { return ms ? new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""; }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }

  function answeredCodes() {
    var set = {};
    messages.forEach(function (m) {
      if (m.role === "user") return;
      (Array.isArray(m.replyTo) ? m.replyTo : [m.replyTo]).forEach(function (c) { if (c) set[c] = true; });
    });
    return set;
  }

  function render() {
    var talk = $("talk");
    var nearEnd = talk.scrollHeight - talk.scrollTop - talk.clientHeight < 80;
    talk.textContent = "";
    if (!messages.length) talk.appendChild(el("p", "empty", EMPTY));
    var answered = answeredCodes();
    var waitingSince = 0;
    messages.forEach(function (m) {
      var mine = m.role === "user";
      var turn = el("div", "turn " + (mine ? "user" : "agent"));
      turn.appendChild(el("div", "said", String(m.text || "")));
      var meta = el("div", "meta");
      meta.appendChild(el("span", null, (mine ? "You" : NAME) + " · " + clock(m.at)));
      if (mine && !answered[m.code]) {
        if (m.delivery === "failed") {
          meta.appendChild(el("span", "bad", NAME + " was not woken (" + String(m.detail || "unknown") + ")"));
          var again = el("button", null, "Ring again");
          again.type = "button";
          again.addEventListener("click", function () { ring(m); });
          meta.appendChild(again);
        } else if (m.delivery === "delivered") {
          if (!waitingSince || m.at < waitingSince) waitingSince = m.at;
        } else {
          meta.appendChild(el("span", null, "sending"));
        }
      }
      turn.appendChild(meta);
      talk.appendChild(turn);
    });
    if (waitingSince) {
      var w = el("div", "working");
      w.appendChild(el("span", "pulse"));
      var t = el("span", null, "");
      t.id = "elapsed";
      w.appendChild(t);
      talk.appendChild(w);
      var tick = function () {
        var node = $("elapsed");
        if (node) node.textContent = NAME + " is working · " + Math.max(0, Math.round((Date.now() - waitingSince) / 1000)) + " s";
      };
      tick();
      if (ticker) clearInterval(ticker);
      ticker = setInterval(tick, 1000);
    } else if (ticker) { clearInterval(ticker); ticker = null; }
    if (nearEnd) talk.scrollTop = talk.scrollHeight;
  }

  // Wake the agent: one short comment into the standing thread. The message text itself stays in the database.
  function bell(c) {
    var text = "Chat: message " + c + " is waiting in the page's database.";
    return threadId
      ? comments.sendToClaude({ threadId: threadId, text: text })
      : comments.anchorFor($("composer")).then(function (anchor) { return comments.sendToClaude({ anchor: anchor, text: text }); });
  }

  function settle(id, sent) {
    return sent.then(function (res) {
      var fresh = !threadId;
      threadId = (res && res.threadId) || threadId;
      if (fresh && threadId) db.doc("control/thread").set({ threadId: threadId, at: Date.now() }).catch(function () {});
      return db.doc("messages/" + id).update({ delivery: "delivered", detail: "" });
    }, function (e) {
      if (e && e.code === "not_found") { threadId = null; db.doc("control/thread").delete().catch(function () {}); }
      return db.doc("messages/" + id).update({ delivery: "failed", detail: errText(e) });
    }).catch(function () {});
  }

  function ring(m) {
    if (!comments || !m || !m.id) return;
    settle(m.id, bell(m.code)).then(checkRing);
  }

  function send() {
    var draft = $("draft");
    var text = draft.value.trim();
    if (!text || !db || !comments || !canRing) return;
    var c = code(), at = Date.now(), id = at + "-" + c;
    var sent = bell(c);                       // straight from the key press or click
    var saved = db.doc("messages/" + id).set({ role: "user", text: text, at: at, code: c, delivery: "sending", detail: "" });
    draft.value = ""; grow(); keepDraft("");
    saved.then(function () { return settle(id, sent); }, function (e) {
      sent.catch(function () {});
      draft.value = text; grow(); keepDraft(text);
      $("note").textContent = "That message was not saved (" + errText(e) + "). It is back in the box.";
      $("note").className = "note bad";
    }).then(checkRing);
    $("talk").scrollTop = $("talk").scrollHeight;
  }

  function grow() { var d = $("draft"); d.style.height = "auto"; d.style.height = Math.min(d.scrollHeight + 2, 176) + "px"; }
  function keepDraft(v) { try { localStorage.setItem("console-draft", v); } catch (e) {} }

  function checkRing() {
    if (!comments) return Promise.resolve();
    return comments.canSendToClaude().then(String, function (e) { return "rejected: " + errText(e); }).then(function (v) {
      canRing = v === "available" && !!db;
      $("send").disabled = !canRing;
      $("draft").disabled = !db;
      $("link").textContent = canRing ? NAME + " can be reached" : NAME + " cannot be reached (" + v + ")";
      $("link").className = "label " + (canRing ? "good" : "warn");
    });
  }

  // Leaving: the Left arrow on an empty box follows the Console link, straight from the key press.
  function note(outcome) {
    if (db) db.collection("jumps").add({ method: "leave", outcome: outcome, at: Date.now() }).catch(function () {});
  }
  function leave(key) {
    var back = $("back");
    if (!back || back.hidden) return;
    note(key + ": link followed");
    back.click();
  }

  $("composer").addEventListener("submit", function (ev) { ev.preventDefault(); send(); });
  $("draft").addEventListener("keydown", function (ev) {
    if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); send(); }
  });
  $("draft").addEventListener("input", function () { grow(); keepDraft($("draft").value); });
  document.addEventListener("keydown", function (ev) {
    if (ev.isComposing || ev.metaKey || ev.ctrlKey || ev.altKey || ev.shiftKey) return;
    if (ev.key === "Escape") { note("esc: the key reached the page"); return; }
    if (ev.key === "ArrowLeft" && !$("draft").value) { ev.preventDefault(); leave("left arrow"); }
  });

  function start() {
    var backLink = $("back");
    if (backLink && !backLink.getAttribute("href")) {
      backLink.hidden = true;
      if ($("back-hint")) $("back-hint").hidden = true;
    }
    $("who").textContent = NAME;
    $("draft").placeholder = "Message " + NAME;
    $("draft").setAttribute("aria-label", "Message " + NAME);
    try { var kept = localStorage.getItem("console-draft"); if (kept) { $("draft").value = kept; } } catch (e) {}
    if (!window.claude || typeof window.claude.use !== "function") {
      $("link").textContent = "this view has no page runtime"; $("link").className = "label warn"; return;
    }
    Promise.all([window.claude.use("db"), window.claude.use("comments")]).then(function (ns) {
      db = ns[0]; comments = ns[1];
      if (!db) { $("link").textContent = "the conversation needs the database"; $("link").className = "label warn"; return; }
      if (!comments) { $("link").textContent = NAME + " cannot be reached from this view"; $("link").className = "label warn"; }
      $("draft").disabled = false; grow();
      try { $("draft").focus(); } catch (e) {}
      checkRing();
      var timer = setTimeout(function () { $("link").textContent = "the conversation did not load"; $("link").className = "label warn"; }, 10000);
      db.collection("messages").orderBy("at", "desc").limit(300).onSnapshot(function (snap) {
        clearTimeout(timer);
        // The newest 300, turned round so they show oldest first. data() is frozen, so copy before adding the id.
        messages = snap.docs.map(function (d) { var m = Object.assign({}, d.data() || {}); m.id = d.id; return m; }).reverse();
        render();
      }, function (e) {
        clearTimeout(timer);
        $("link").textContent = "the conversation did not load: " + errText(e); $("link").className = "label bad";
      });
      db.doc("control/thread").get().then(function (snap) {
        var d = snap.exists ? snap.data() : null;
        if (d && typeof d.threadId === "string" && !threadId) threadId = d.threadId;
      }, function () {});
    });
    window.addEventListener("focus", function () { checkRing(); });
  }
  start();
})();
