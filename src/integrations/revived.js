import { hhmm, nice } from "../utils.js";
import { label } from "../i18n.js";

// hon-revived (mmalolepszy/hon-revived), English entity names. Status, plus starting a programme from the programmes card.
//   sensor.<entity>_machine_status  ready | running | pause | scheduled | error | test | ending   (off, ready and finished are all "ready")
//   sensor.<entity>_phase, _time_remaining (minutes), _program, _temperature, _spin, _drying_level, _cycles_total (not every machine)
//   binary_sensor.<entity>_remote_control_enabled, _door_open, _appliance_connection (switched on; not every machine has the last two)
const RV = {
  machine: { ready: "Ready", running: "Running", pause: "Paused", scheduled: "Scheduled", error: "Error", ending: "Ending" },
  phase: { ready: "", washing: "Washing", spin: "Spin", rinse: "Rinse", drying: "Drying", heat_stroke: "Drying", steam: "Steam", weighting: "Weighing",
           scheduled: "Scheduled", tumbling: "Tumbling", refresh: "Refresh", heating: "Heating", cooldown: "Cooldown", unknown: "" },
};
// a programme's name: your own from names:, else Home Assistant's translation, else tidied up from the key
const rvName = (h, st, k, names, lang) => {
  const own = label(k, names, lang);
  if (own !== label(k, null, lang)) return own;
  try { const f = st && h.formatEntityState?.(st, k); if (f && f !== k) return f; } catch (e) {}
  return own;
};
// the appliance's connection sensor. Set up before hon-revived renamed it, it can still be called ..._remote_control, so look for
// the connectivity sensor on the same device
const rvConn = (h, dev) => {
  const own = h?.states[`binary_sensor.${dev}_appliance_connection`];
  if (own) return own;
  const id = h?.entities?.[`sensor.${dev}_machine_status`]?.device_id;
  if (!id) return null;
  const hits = Object.values(h.entities).filter(e => e.device_id === id && e.entity_id.startsWith("binary_sensor.")
    && h.states[e.entity_id]?.attributes?.device_class === "connectivity");
  return hits.length === 1 ? h.states[hits[0].entity_id] : null;
};

const revivedReader = {
  // hon-revived: status only
  _readRevived() {
    const c = this._config, dev = c.entity, washer = c.appliance === "washer", T = k => this._tr(k);
    const st = this._st(`sensor.${dev}_machine_status`), machine = st?.state ?? null, ph = this._val("phase");
    const on = ["running", "pause", "scheduled", "ending"].includes(machine), paused = machine === "pause", waiting = machine === "scheduled";
    const phase = ph != null ? (RV.phase[ph] != null ? T(RV.phase[ph]) : nice(ph)) : "", status = machine == null ? "—" : T(RV.machine[machine] || nice(machine));
    const cool = on && ph === "cooldown";
    // Off, ready and finished are all "ready". A cycle has finished if it turned "ready" after the machine was switched on
    // or, on machines without a connection sensor, after the door was shut and with the cycle counter going up since.
    // Everything changes at once when Home Assistant restarts, so a minute's difference is needed.
    const conn = rvConn(this._hass, dev), doorS = this._st(`binary_sensor.${dev}_door_open`), cyc = this._st(`sensor.${dev}_cycles_total`);
    const at = e => Date.parse(e?.last_changed || ""), after = (a, b) => at(a) - at(b) > 60000;
    const known = conn && (conn.state === "on" || conn.state === "off"), powered = known ? on || conn.state === "on" : on;
    const left = parseFloat(this._st(`sensor.${dev}_time_remaining`)?.state);
    // Some machines drop their connection a few minutes after a programme ends (auto standby) although nobody switched
    // them off. If it went off 1-15 min after the cycle turned "ready", the cycle had really finished (counter went up or
    // nothing left), and the door hasn't been opened since, the washing is still inside: keep showing Finished (up to 12 h).
    const standby = known && conn.state === "off" && after(conn, st) && at(conn) - at(st) < 15 * 60000
      && (Math.abs(at(cyc) - at(st)) < 10 * 60000 || !(left > 10)) && !(doorS && at(doorS) > at(st)) && Date.now() - at(st) < 12 * 3600e3;
    const ended = machine === "ready" && (known ? (conn.state === "on" && after(st, conn) && (after(cyc, conn) || !(left > 10))) || standby   // more left: it was stopped early
      : doorS?.state === "off" && after(st, doorS) && after(cyc, doorS) && Date.now() - at(st) < 12 * 3600e3);
    const done = ended && !(doorS && doorS.state === "on");
    const idle = machine === "ready" && known && !powered;
    const pill = machine == null ? T("Disconnected") : done ? T("Finished") : idle ? T("Off") : machine === "running" && phase ? phase : status;
    // time_remaining is whole minutes; count down from when it last changed. Paused or scheduled: hold it still.
    const rem = this._st(`sensor.${dev}_time_remaining`), mins = parseFloat(rem?.state), now = Date.now();
    let end = NaN, hold = null, floor = 0;
    if (on && mins > 0) {
      const since = Date.parse(rem.last_updated);
      if (paused || waiting) { hold = now; end = now + mins * 60000; }
      else {
        end = Math.max(now, (since <= now ? since : now) + mins * 60000);
        floor = (mins - 1) * 60000;   // the machine can stay on a minute (balancing the spin), so don't count on past its own figure
      }
    }
    // remember when the cycle began, for the ring (a pause must not move it)
    const key = `hon-rv-start-${dev}`;
    let start = NaN;
    try {
      if (on && !waiting) {
        start = Number(localStorage.getItem(key));
        if (!start || now - start > 24 * 3600e3) {
          const since = Date.parse(st.last_changed);
          start = machine === "running" && since < now ? since : now;
          localStorage.setItem(key, String(start));
        }
      } else if (machine != null) localStorage.removeItem(key);
    } catch (e) { start = on && !waiting ? Date.parse(st.last_changed) : NaN; }
    const prog = this._val("program"), named = prog && !/^no[ _]program$/i.test(prog);
    // A programme started from the card can run under a different name on the machine (Darks reports synthetic_and_coloured),
    // so show what was chosen for that cycle: matched by its start time, then for as long as the machine reports the same programme.
    let mine = null;
    try {
      const mk = `hon-rv-started-${dev}`, m = JSON.parse(localStorage.getItem(mk) || "null");
      if (m && now - m.at < 24 * 3600e3) {
        if (on && !waiting && m.p == null && Math.abs(start - m.at) < 180000 && named) { m.p = prog; localStorage.setItem(mk, JSON.stringify(m)); }
        if (on && !waiting && Math.abs(start - m.at) >= 180000) localStorage.removeItem(mk);   // a newer cycle, started on the machine
        else if (m.p != null && m.p === prog) mine = m.k;
      } else if (m) localStorage.removeItem(mk);
    } catch (e) {}
    const rows = [[T("Programme"), mine ? rvName(this._hass, this._st(`select.${dev}_program`), mine, c.names, this._lang)
      : named ? rvName(this._hass, this._st(`sensor.${dev}_program`), prog, c.names, this._lang) : "—", "programme"]];
    if (washer) {
      const t = this._val("temperature"), s = this._val("spin");
      rows.push([T("Temp · Spin"), `${t != null ? t + " °C" : "—"} · ${s != null && s !== "0" ? s + " rpm" : "—"}`, "temp_spin"]);
    } else {
      const dl = this._val("drying_level") ?? this._val("dry_level");   // before the start it's only the dial's default
      rows.push([T("Dry level"), dl != null && dl !== "no_dry" && (on || done) ? nice(dl) : "—", "dry_level"]);
    }
    rows.push([T("Status"), done ? T("Finished") : idle ? T("Off") : status, "status"]);
    rows.push([T(on ? "Ends" : "Cycles"), on ? (isNaN(end) || paused || waiting ? "—" : hhmm(new Date(Math.max(end, now + floor)), this._lang)) : this._val("cycles_total") ?? "—", "ends"]);
    return { powered, on, done, cool, paused, phase: paused ? T("Paused") : phase, pill, start, end, hold, floor, idle, pct: null, rows, canOff: false, canStart: false, noControls: true,
      door: this._st(`binary_sensor.${dev}_door_open`) };
  }
};

export { RV, rvName, rvConn, revivedReader };
