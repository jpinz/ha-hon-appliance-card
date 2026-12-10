// a state in Home Assistant's words (the integration's own translations), else tidied up
const fmtState = (h, s, v = s?.state) => {
  try { if (s && h?.formatEntityState) { const f = h.formatEntityState(s, v); if (f) return f; } } catch (e) {}
  return v == null ? "" : nice(v);
};
const nice = v => String(v).replace(/_/g, " ").replace(/^\w/, c => c.toUpperCase());
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const fmt = s => { s = Math.max(0, Math.round(s));
  return `${Math.floor(s / 3600)}:${String(Math.floor(s % 3600 / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };
const hhmm = (d, lang) => d.toLocaleTimeString(lang && lang !== "en" ? lang : [], { hour: "2-digit", minute: "2-digit" });


export { fmtState, nice, esc, fmt, hhmm };
