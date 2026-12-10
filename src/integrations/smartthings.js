import { hhmm, nice } from "../utils.js";

// Samsung via Home Assistant's SmartThings integration. With the device called "Washer" it creates:
//   sensor.washer_machine_state   run | pause | stop
//   sensor.washer_job_state       wash, rinse, spin, drying, cooling, finish(ed), none, ... (dryers: drying, cooling, finished, ...)
//   sensor.washer_completion_time timestamp the cycle ends      sensor.washer_progress   0-100 %
//   binary_sensor.washer_remote_control                           switch.washer            power
//   select.washer                 run | pause | stop (needs Remote Control)
//   select.washer_water_temperature, select.washer_spin_level   (washers)
const ST = {
  machine: { run: "Running", pause: "Paused", stop: "Ready" },
  phase: { wash: "Washing", ai_wash: "Washing", air_wash: "Air wash", pre_wash: "Pre-wash", rinse: "Rinse", ai_rinse: "Rinse",
           spin: "Spin", ai_spin: "Spin", drying: "Drying", ai_drying: "Drying", dehumidifying: "Drying", cooling: "Cooldown",
           weight_sensing: "Weighing", delay_wash: "Scheduled", wrinkle_prevent: "Anti-crease", refreshing: "Refresh",
           sanitizing: "Sanitising", internal_care: "Self clean", freeze_protection: "Freeze guard", finish: "Finished", finished: "Finished", none: "" },
};

const smartthingsReader = {
  // Samsung via SmartThings: machine_state run/pause/stop, job_state for the phase, completion_time and progress
  _readST() {
    const c = this._config, dev = c.entity, washer = c.appliance === "washer";
    const machine = this._val("machine_state"), job = this._val("job_state");
    const power = this._st(`switch.${dev}`), progress = parseFloat(this._val("progress"));
    const on = machine === "run" || machine === "pause";
    const powered = on || power?.state === "on";
    const done = !on && (job === "finish" || job === "finished" || (powered && progress >= 100));
    const cool = on && job === "cooling";
    const T = k => this._tr(k), phase = job != null ? (ST.phase[job] != null ? T(ST.phase[job]) : nice(job)) : "";
    const pill = on ? (machine === "pause" ? T("Paused") : phase || T("Running")) : T(done ? "Finished" : powered ? "Ready" : "Off");

    // completion_time is the finish timestamp; when idle it can be stale, so only trust it when it's ahead
    let end = Date.parse(this._val("completion_time") || "");
    if (!on && !(end > Date.now())) end = NaN;
    // not every Samsung reports progress, so remember when the cycle began and work it out from completion_time.
    // The first time we see it running, that's when machine_state last turned to run (pausing later doesn't move it).
    const key = `hon-st-start-${dev}`;
    let start = NaN;
    try {
      if (on) {
        start = Number(localStorage.getItem(key));
        if (!start || (end > 0 && end - start > 12 * 3600e3)) {   // none yet, or left over from an older cycle
          const since = Date.parse(this._st(`sensor.${dev}_machine_state`)?.last_changed || "");
          start = machine === "run" && since < Date.now() ? since : Date.now();
          localStorage.setItem(key, String(start));
        }
      } else localStorage.removeItem(key);
    } catch (e) { start = on ? Date.parse(this._st(`sensor.${dev}_machine_state`)?.last_changed || "") : NaN; }
    const sel = k => this._st(`select.${dev}_${k}`)?.state;
    const rows = [];
    if (washer) {
      const t = sel("water_temperature"), s = sel("spin_level");
      const temp = t == null || t === "none" ? "—" : /^\d+$/.test(t) ? `${t} °C` : nice(t);
      const spin = s == null || s === "none" ? "—" : /^\d+$/.test(s) ? `${s} rpm` : nice(s);
      rows.push([T("Temp · Spin"), `${temp} · ${spin}`, "temp_spin"]);
    }
    rows.push([T("Status"), T(on ? ST.machine[machine] : done ? "Finished" : powered ? "Ready" : "Off"), "status"]);
    rows.push([T("Ends"), isNaN(end) || !on ? "—" : hhmm(new Date(end), this._lang), "ends"]);
    return { powered, on, done, cool, paused: machine === "pause", phase, pill, start, end,
      pct: on && progress > 0 ? progress : null, rows,   // missing or stuck at 0: fall back to start -> completion_time
      canOff: !!power, canStart: powered && !on && !done && !!this._st(`select.${dev}`), door: null };
  }
};

export { ST, smartthingsReader };
