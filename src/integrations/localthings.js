import { fmtState, hhmm } from "../utils.js";

// Samsung via LocalThings (github.com/mbillow/localthings), local control without the cloud. Its entity IDs follow
// Home Assistant's language ("Machine state", "Estado da máquina" ...), so the card finds them by device and
// translation_key instead of by name:
//   sensor   machine_state idle | active | pause      progress  the phase (wash, rinse, spin, drying, cooling, finish ...)
//            progress_percentage 0-100                finish_time timestamp      completion_minutes  minutes left
//   binary_sensor remote_control                      switch (or binary_sensor) power_switch
//   button   start (also resumes), pause, stop        select  washer_cycle_* / dryer_cycle_* / cycle: the programmes
//   select   wash_temperature, spin_speed (washers), dryer_dry_level / washer_dry_level (dry level or dry time)
const LT_KEYS = { machine_state: ["sensor"], progress: ["sensor"], progress_percentage: ["sensor"], finish_time: ["sensor"],
  completion_minutes: ["sensor"], remote_control: ["binary_sensor"], power_switch: ["switch", "binary_sensor"],
  start: ["button"], pause: ["button"], stop: ["button"], wash_temperature: ["select"], spin_speed: ["select"],
  dry_level: ["select"], cycle: ["select"] };
const LT_PHASE = { wash: "Washing", rinse: "Rinse", spin: "Spin", drying: "Drying", dryingwithdooropen: "Drying", cooling: "Cooldown",
  weightsensing: "Weighing", delaywash: "Scheduled", prewash: "Pre-wash", steaming: "Steam", airwashing: "Air wash",
  sanitizing: "Sanitising", finish: "Finished", idle: "", none: "" };
// translation_key -> entity_id for the LocalThings washer or dryer this card is for, or null if there isn't one.
// Picks the device by  device: (its id or name), else by  entity: (an entity ID or the start of one), else the first
// LocalThings device of the right kind (a washer has a washer cycle or wash temperature; a dryer a dryer cycle or dry level).
function ltEntities(h, c) {
  const devs = {}, kind = {};
  for (const e of Object.values(h?.entities || {})) {
    if (e.platform !== "localthings" || !e.device_id) continue;
    const dom = e.entity_id.split(".")[0], raw = e.translation_key || "";
    let k = raw;
    if (/^(washer_|dryer_)?cycle(_|$)/.test(raw)) k = "cycle";   // washer_cycle_table_02, dryer_cycle_table_03, cycle
    else if (/^(washer|dryer)_dry_level$/.test(raw)) k = "dry_level";
    if (/^washer_cycle|^wash_temperature$|^spin_speed$/.test(raw)) kind[e.device_id] = "washer";
    else if (/^dryer_cycle|^dryer_dry_level$/.test(raw) && kind[e.device_id] !== "washer") kind[e.device_id] = "dryer";
    const d = devs[e.device_id] ??= { _all: [] };
    d._all.push(e.entity_id);
    // a switch beats a read-only binary_sensor for power
    if (LT_KEYS[k]?.includes(dom) && (!d[k] || (k === "power_switch" && dom === "switch"))) d[k] = e.entity_id;
  }
  const ids = Object.keys(devs).sort();
  let dev;
  if (c.device) {
    const want = String(c.device).toLowerCase();
    dev = ids.find(id => id === c.device || [h.devices?.[id]?.name_by_user, h.devices?.[id]?.name].some(n => n && n.toLowerCase() === want));
  } else if (c.entity) {
    const want = String(c.entity).toLowerCase();
    dev = ids.find(id => devs[id]._all.some(x => x === want || x.split(".")[1].startsWith(want)));
  } else dev = ids.find(id => kind[id] === c.appliance);
  return dev ? { ...devs[dev], device: dev } : null;
}

const localthingsReader = {
  // Samsung via LocalThings: machine_state idle/active/pause, progress for the phase, completion_minutes for the time left
  _readLT() {
    const c = this._config, h = this._hass, washer = c.appliance === "washer", T = k => this._tr(k);
    const lt = this._ltMap() || {}, st = k => this._st(lt[k]);
    const machine = st("machine_state")?.state, job = st("progress")?.state, power = st("power_switch");
    const on = machine === "active" || machine === "pause";
    const powered = on || power?.state === "on";
    const done = !on && job === "finish";
    const cool = on && job === "cooling";
    const phase = job == null ? "" : LT_PHASE[job] != null ? (LT_PHASE[job] && T(LT_PHASE[job])) : fmtState(h, st("progress"));
    const pill = on ? (machine === "pause" ? T("Paused") : phase || T("Running")) : T(done ? "Finished" : powered ? "Ready" : "Off");

    // completion_minutes counts whole minutes, so count down from when it last changed; finish_time is the fallback
    const rem = st("completion_minutes");
    let end = NaN;
    if (rem && (on || powered) && parseFloat(rem.state) > 0) {
      const key = rem.last_updated + rem.state;
      if (this._remKey !== key) { this._remKey = key; this._remEnd = Date.parse(rem.last_updated) + parseFloat(rem.state) * 60000; }
      end = on ? this._remEnd : Date.now() + parseFloat(rem.state) * 60000;   // idle: the selected programme's length
    }
    if (isNaN(end) && on) end = Date.parse(st("finish_time")?.state || "");
    const progress = parseFloat(st("progress_percentage")?.state);
    const start = on ? Date.parse(st("machine_state")?.last_changed || "") : NaN;

    const sel = k => { const s = st(k); return s ? fmtState(h, s) : null; };
    const unit = (k, u) => { const v = st(k)?.state; return v == null || v === "none" ? "—" : /^\d+$/.test(v) ? `${v} ${u}` : sel(k); };
    const cycle = st("cycle");
    const rows = [[T("Programme"), cycle ? c.names[cycle.state] ?? c.names[sel("cycle")] ?? sel("cycle") : "—", "programme"]];
    if (washer) rows.push([T("Temp · Spin"), `${unit("wash_temperature", "°C")} · ${unit("spin_speed", "rpm")}`, "temp_spin"]);
    else rows.push([T("Dry level"), sel("dry_level") ?? "—", "dry_level"]);
    rows.push([T("Status"), pill, "status"]);
    rows.push([T("Ends"), on && !isNaN(end) ? hhmm(new Date(end), this._lang) : "—", "ends"]);
    return { powered, on, done, cool, paused: machine === "pause", phase, pill, start, end,
      pct: on && progress > 0 ? progress : null, rows,
      canOff: !!lt.power_switch?.startsWith("switch."), canStart: powered && !on && !done && !!lt.start, door: null,
      locked: machine === "active" };   // no door sensor: locked while it runs, unlocked when paused or finished
  }
};

export { LT_PHASE, ltEntities, localthingsReader };
