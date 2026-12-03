// Console core for the page that lists an agency's agents. Shipped with the console skill and put
// into the page each time the skill renders it; it is not part of the template.
// It expects these elements: #agents #state
// and this data: collection "agents" {order, name, role, url}; a row's document id is the agent's id,
// and a link ending in #agent-<id> selects that agent on arrival.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var agents = [];
  var at = 0;
  var placed = false;   // the selection is restored once, when the list first arrives

  // Which agent to select on arrival: the one named in the link (#agent-<id>, set by an agent
  // page's Console link), else the one last selected in this browser.
  function remember(id) { try { localStorage.setItem("console-last", String(id || "")); } catch (e) {} }
  function wanted() {
    var h = (location.hash || "").replace(/^#/, "");
    if (h.indexOf("agent-") === 0) return h.slice(6);
    try { return localStorage.getItem("console-last") || ""; } catch (e) { return ""; }
  }

  function errText(e) { return e && (e.name || e.code || e.message) ? [e.name || e.code, e.message].filter(Boolean).join(": ") : String(e); }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function safeUrl(u) { return typeof u === "string" && u.indexOf("https://") === 0 ? u : ""; }

  function render() {
    var box = $("agents");
    box.textContent = "";
    if (!agents.length) { box.appendChild(el("p", "empty", "No agents yet. An agent appears here once /agency:console has been run in its session.")); return; }
    if (at >= agents.length) at = agents.length - 1;
    agents.forEach(function (a, i) {
      var url = safeUrl(a.url);
      // The whole row is the link, so a click anywhere on it opens the agent.
      var row = el(url ? "a" : "div", "agent" + (i === at ? " on" : "") + (url ? "" : " off"));
      row.id = "row-" + i;
      if (url) {
        row.href = url;
        row.addEventListener("click", function () { remember(a.id); });
      }
      row.appendChild(el("span", "mark", i === at ? "›" : ""));
      var info = el("span", "info");
      info.appendChild(el("span", "who", String(a.name || "")));
      if (a.role) info.appendChild(el("span", "role", String(a.role)));
      row.appendChild(info);
      row.appendChild(el("span", "go", url ? "→" : ""));
      row.addEventListener("mouseenter", function () { if (at !== i) { at = i; render(); } });
      box.appendChild(row);
    });
  }

  document.addEventListener("keydown", function (ev) {
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    // Down on the last agent goes to the first and Up on the first to the last, so a template that
    // draws the agents in a ring has no dead end.
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      ev.preventDefault();
      if (agents.length > 1) {
        at = (at + (ev.key === "ArrowDown" ? 1 : agents.length - 1)) % agents.length;
        remember(agents[at].id); render();
      }
      return;
    }
    if (ev.key === "Enter" || ev.key === "ArrowRight") {
      var row = $("row-" + at);
      if (row && row.href) { ev.preventDefault(); row.click(); }   // followed straight from the key press, so it opens in place
    }
  });

  function start() {
    try { $("agents").focus(); } catch (e) {}
    if (!window.claude || typeof window.claude.use !== "function") { $("state").textContent = "this view has no page runtime"; return; }
    window.claude.use("db").then(function (db) {
      if (!db) { $("state").textContent = "the list needs the database"; return; }
      var timer = setTimeout(function () { $("state").textContent = "the list did not load"; }, 10000);
      db.collection("agents").orderBy("order", "asc").onSnapshot(function (snap) {
        clearTimeout(timer);
        // data() is frozen, so copy each row before adding its id
        agents = snap.docs.map(function (x) { var a = Object.assign({}, x.data() || {}); a.id = x.id; return a; });
        if (!placed && agents.length) {
          var w = wanted();
          for (var i = 0; i < agents.length; i++) { if (agents[i].id === w) { at = i; break; } }
          placed = true;
        }
        $("state").textContent = agents.length + (agents.length === 1 ? " agent" : " agents");
        render();
      }, function (e) { clearTimeout(timer); $("state").textContent = "the list did not load: " + errText(e); });
    });
  }
  start();
})();
