/* Ask AURCAP: a Gemini assistant panel for the dashboard.
 * It talks to the AURCAP Voice agent (github.com/nhasani92/aurcap-voice-agent), which runs on
 * Google Cloud Run and calls Gemini through Vertex AI. If the agent can't be reached, the panel
 * says so and the rest of the dashboard keeps working as before.
 * Point it at another agent with <script>window.AURCAP_API = "https://...";</script> before this file.
 */
(function () {
  const API = (window.AURCAP_API || "https://aurcap-voice-32438647957.asia-south1.run.app").replace(/\/$/, "");
  const EXAMPLES = [
    "How bad is the heat risk in Mehdipatnam?",
    "What is the flood risk in Malakpet?",
    "Draft a work order to clear a blocked drain in Malakpet",
  ];
  let sessionId = "";
  let marker = null;

  const fab = document.createElement("button");
  fab.className = "ask-fab";
  fab.type = "button";
  fab.setAttribute("aria-expanded", "false");
  fab.setAttribute("aria-controls", "ask-aurcap-panel");
  fab.textContent = "Ask AURCAP";

  const panel = document.createElement("section");
  panel.className = "ask-panel";
  panel.id = "ask-aurcap-panel";
  panel.setAttribute("aria-label", "Ask AURCAP, Gemini assistant");
  panel.innerHTML = `
    <div class="ask-head"><div><strong>Ask AURCAP</strong><small>Gemini on Google Cloud · Hyderabad demo data</small></div>
      <button type="button" aria-label="Close">×</button></div>
    <div class="ask-log" role="log" aria-live="polite"></div>
    <form class="ask-form"><label class="sr-only" for="ask-aurcap-input" style="position:absolute;left:-9999px">Your question</label>
      <textarea id="ask-aurcap-input" placeholder="Ask about heat, flood risk or a work order"></textarea>
      <button type="submit">Ask</button></form>`;
  document.body.append(fab, panel);

  const log = panel.querySelector(".ask-log");
  const form = panel.querySelector("form");
  const input = panel.querySelector("textarea");
  const sendBtn = form.querySelector("button");

  function add(kind, text) {
    const el = document.createElement("div");
    el.className = "ask-msg " + kind;
    el.textContent = text;
    log.append(el);
    log.scrollTop = log.scrollHeight;
    return el;
  }

  const examples = document.createElement("div");
  examples.className = "ask-examples";
  EXAMPLES.forEach((q) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = q;
    b.addEventListener("click", () => ask(q));
    examples.append(b);
  });
  add("bot", "Ask me about heat, flood risk or infrastructure in the Hyderabad demo area. I'll find the place on the map.");
  log.append(examples);

  function toggle(open) {
    panel.classList.toggle("open", open);
    fab.setAttribute("aria-expanded", String(open));
    if (open) input.focus();
  }
  fab.addEventListener("click", () => toggle(!panel.classList.contains("open")));
  panel.querySelector(".ask-head button").addEventListener("click", () => toggle(false));
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); }
  });
  form.addEventListener("submit", (e) => { e.preventDefault(); ask(input.value); });

  function showPlace(place) {
    if (!place || typeof map === "undefined") return;
    try {
      if (marker) marker.remove();
      marker = L.marker([place.lat, place.lon]).addTo(map).bindPopup(place.name).openPopup();
      map.flyTo([place.lat, place.lon], 14, { duration: 1.2 });
    } catch (err) { /* map not ready; the answer still shows */ }
  }

  async function ask(text) {
    text = (text || "").trim();
    if (!text) return;
    input.value = "";
    add("you", text);
    sendBtn.disabled = true;
    const waiting = add("bot", "Thinking…");
    try {
      const body = new FormData();
      body.append("session_id", sessionId);
      body.append("text", text);
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 60000);
      const res = await fetch(API + "/api/turn", { method: "POST", body, signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      sessionId = data.session_id || sessionId;
      waiting.textContent = data.answer || "(No answer came back.)";
      const tools = (data.trace || []).map((s) => s.tool).filter(Boolean);
      if (tools.length) {
        const steps = document.createElement("div");
        steps.className = "ask-steps";
        steps.textContent = "Gemini used: " + tools.join(" → ");
        waiting.append(steps);
      }
      (data.drafts || []).forEach((d) => add("note", "Work order draft " + d.id + " (" + d.status + "): " + d.readback));
      showPlace(data.place);
    } catch (err) {
      waiting.className = "ask-msg note";
      waiting.textContent = "The Gemini assistant can't be reached right now. The rest of the dashboard works as usual.";
    } finally {
      sendBtn.disabled = false;
      log.scrollTop = log.scrollHeight;
    }
  }
})();
