import { fmtState, hhmm } from "../utils.js";

// LG via Home Assistant's LG ThinQ integration (cloud). Entity IDs follow the device name and Home Assistant's language, so,
// like LocalThings, the card finds them by device and translation_key (a WashCombo's mini drum adds "_for_location"):
//   sensor   current_state power_off | initial | detecting | running | rinsing | spinning | drying | cool_down | pause | reserved | end ...
//            remain   timestamp the cycle ends         total  the cycle's length in minutes        cycle_count
//            relative_to_start_wm  timestamp a delayed start begins
//   binary_sensor remote_control_enabled ("Remote start")
//   select   operation_mode  start | stop (pauses) | power_off | wake_up      switch  operation_power
// The device's model is "<model> (DEVICE_WASHER)", DEVICE_DRYER, DEVICE_WASHTOWER_WASHER ... A WashTower set up as one
// device becomes two Home Assistant devices, "<name> washer" and "<name> dryer", both DEVICE_WASHTOWER.
const LG_KEYS = { current_state: ["sensor"], remain: ["sensor"], total: ["sensor"], relative_to_start_wm: ["sensor"], cycle_count: ["sensor"],
  remote_control_enabled: ["binary_sensor"], operation_mode: ["select"], operation_power: ["switch"] };
const LG_KIND = { DEVICE_WASHER: "washer", DEVICE_WASHTOWER_WASHER: "washer", DEVICE_WASHCOMBO_MAIN: "washer", DEVICE_WASHCOMBO_MINI: "washer",
  DEVICE_DRYER: "dryer", DEVICE_WASHTOWER_DRYER: "dryer" };
// "" means: standing by, not running
const LG_PHASE = { detecting: "Weighing", rinsing: "Rinse", spinning: "Spin", drying: "Drying", cool_down: "Cooldown", cooling: "Cooldown",
  end_cooling: "Cooldown", prewash: "Pre-wash", refreshing: "Refresh", steam: "Refresh", stay: "Refresh", steam_softening: "Steam",
  wrinkle_care: "Anti-crease", reserved: "Scheduled", frozen_prevent_running: "Freeze guard", pause: "Paused", frozen_prevent_pause: "Paused" };
const LG_IDLE = ["initial", "initializing", "standby", "sleep", "firmware", "fota", "cancel", "frozen_prevent_initial", "power_on"];
const LG_DONE = ["end", "running_end", "complete", "done"];
const lgKind = d => {
  const type = /\((DEVICE_[A-Z_]+)\)\s*$/.exec(d?.model || "")?.[1];
  if (type !== "DEVICE_WASHTOWER") return LG_KIND[type];
  // the WashTower's two halves: their identifiers (and default names) end in washer / dryer
  const ids = (d.identifiers || []).flat().map(String), name = String(d.name || "").toLowerCase();
  if (ids.some(x => /_dryer$/i.test(x)) || name.endsWith("dryer")) return "dryer";
  if (ids.some(x => /_washer$/i.test(x)) || name.endsWith("washer")) return "washer";
};
// translation_key -> entity_id for the LG ThinQ washer or dryer this card is for, or null. Picks the device the same way
// as ltEntities: by  device:, else by  entity:, else the first LG ThinQ washer (or dryer) found.
function lgEntities(h, c) {
  const devs = {};
  for (const e of Object.values(h?.entities || {})) {
    if (e.platform !== "lg_thinq" || !e.device_id) continue;
    const dom = e.entity_id.split(".")[0], k = String(e.translation_key || "").replace(/_for_location$/, "");
    const d = devs[e.device_id] ??= { _all: [] };
    d._all.push(e.entity_id);
    if (LG_KEYS[k]?.includes(dom) && !d[k]) d[k] = e.entity_id;
  }
  const ids = Object.keys(devs).filter(id => devs[id].current_state).sort();
  let dev;
  if (c.device) {
    const want = String(c.device).toLowerCase();
    dev = ids.find(id => id === c.device || [h.devices?.[id]?.name_by_user, h.devices?.[id]?.name].some(n => n && n.toLowerCase() === want));
  } else if (c.entity) {
    const want = String(c.entity).toLowerCase();
    dev = ids.find(id => devs[id]._all.some(x => x === want || x.split(".")[1].startsWith(want)));
  } else dev = ids.find(id => lgKind(h.devices?.[id]) === c.appliance);
  return dev ? { ...devs[dev], device: dev } : null;
}

const lgReader = {
  // LG via LG ThinQ: current_state for the status and phase, remain (the end timestamp) and total (minutes) for the time
  _readLG() {
    const c = this._config, h = this._hass, washer = c.appliance === "washer", T = k => this._tr(k);
    const lg = this._ltMap() || {}, st = k => this._st(lg[k]);
    const cur = st("current_state"), state = cur?.state, power = st("operation_power");
    const paused = state === "pause" || state === "frozen_prevent_pause", waiting = state === "reserved";
    const done = LG_DONE.includes(state);
    const on = !!state && state !== "power_off" && state !== "error" && !done && !LG_IDLE.includes(state);
    const powered = on || power?.state === "on" || (!!state && state !== "power_off" && !power);
    const cool = on && !washer && ["cool_down", "cooling", "end_cooling"].includes(state);
    const phase = state === "running" ? T(washer ? "Washing" : "Drying") : on ? (LG_PHASE[state] ? T(LG_PHASE[state]) : fmtState(h, cur)) : "";
    const pill = state == null ? T("Off") : state === "error" ? T("Error") : on ? phase || T("Running")
      : T(done ? "Finished" : powered ? "Ready" : "Off");

    // remain is set to "now + time left" and only moves when that's out by more than a minute, so it counts down by itself.
    // Paused or delayed: the time left stands still, so hold the clock.
    const rem = st("remain"), tot = parseFloat(st("total")?.state), now = Date.now();
    let end = Date.parse(rem?.state || ""), hold = null;
    if ((paused || waiting) && !isNaN(end)) { hold = now; end = now + Math.max(0, end - Date.parse(rem.last_changed)); }
    else if (!on && powered && tot > 0) end = now + tot * 60000;   // switched on, not started: the selected programme's length
    else if (!on) end = NaN;
    const start = on && tot > 0 && !isNaN(end) ? end - tot * 60000 : NaN;
    const startsAt = waiting ? Date.parse(st("relative_to_start_wm")?.state || "") : NaN;
    const ends = waiting && startsAt > now && tot > 0 ? startsAt + tot * 60000 : end;

    const ops = h.states[lg.operation_mode]?.attributes?.options || [];
    const rows = [[T("Status"), pill, "status"],
      [T(on ? "Ends" : "Cycles"), on ? (isNaN(ends) || paused ? "—" : hhmm(new Date(ends), this._lang)) : st("cycle_count")?.state ?? "—", "ends"]];
    return { powered, on, done, cool, paused, phase, pill, start, end, hold, pct: null, rows,
      canOff: powered && (!!power || ops.includes("power_off")), canStart: powered && !on && !done && ops.includes("start"),
      canPause: ops.includes("stop"), canStop: false, door: null, locked: on && !paused };   // no door sensor
  }
};

export { LG_PHASE, LG_IDLE, LG_DONE, lgEntities, lgReader };
