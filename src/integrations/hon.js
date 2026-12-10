import { hhmm } from "../utils.js";
import { label } from "../i18n.js";

const HON = {
  washer: {
    mode: { 0: "Disconnected", 1: "Ready", 2: "Running", 3: "Paused", 4: "Scheduled", 5: "Scheduled", 6: "Error", 7: "Finished", 9: "Ending" },
    phase: { 0: "Ready", 1: "Washing", 2: "Washing", 3: "Spin", 4: "Rinse", 5: "Rinse", 6: "Rinse", 7: "Drying", 8: "Drying", 9: "Steam",
             10: "Ready", 11: "Spin", 12: "Weighing", 13: "Weighing", 14: "Washing", 15: "Washing", 16: "Washing", 17: "Rinse", 18: "Rinse",
             19: "Scheduled", 20: "Tumbling", 24: "Refresh", 25: "Washing", 26: "Heating", 27: "Washing" },
  },
  dryer: {
    mode: { 0: "Disconnected", 1: "Ready", 2: "Running", 3: "Paused", 4: "Scheduled", 5: "Scheduled", 6: "Error", 7: "Finished", 9: "Ending" },
    phase: { 0: "Waiting", 1: "Drying", 2: "Drying", 3: "Cooldown" },
    dry_level: { 3: "Cupboard dry", 12: "Extra dry", 13: "Ready to store", 14: "Ready to iron" },
  },
};
// binary_sensor.*_status is the POWER state: "on" also covers "switched on, programme picked, not started".
// Only these machMode values mean a cycle is under way: 2 Running, 3 Paused, 4/5 Scheduled, 9 Ending.
const RUNNING_MODES = ["2", "3", "4", "5", "9"];


const honReader = {
  // hOn often reports "No program" (or the last run's name) for cycles started on the dial.
  // Order: what this dashboard just started > program_name > "Programme #code".
  _programme(powered) {
    const code = this._val("program_code"), prog = this._val("program_name");
    try {
      const mine = JSON.parse(localStorage.getItem(`hon-started-${this._config.entity}`) || "null");
      if (mine && powered && Date.now() - mine.at < 6 * 3600e3) return label(mine.k, this._config.names, this._lang);
    } catch (e) {}
    if (prog && !["No program", "home_assistant"].includes(prog)) return label(prog, this._config.names, this._lang);
    return code != null && code !== "0" ? this._tr("prog_code", code) : "—";
  },

  // hOn: what the machine is doing, in the shape _render draws
  _readHon() {
    const c = this._config, dev = c.entity, washer = c.appliance === "washer";
    const status = this._st(`binary_sensor.${dev}_status`);
    const powered = status?.state === "on";
    const mode = this._val("mode"), phaseCode = this._val("program_phase");
    const on = powered && RUNNING_MODES.includes(mode);
    const done = !on && mode === "7";
    const cool = on && !washer && phaseCode === "3";
    const phase = this._name("phase", phaseCode) || (phaseCode != null ? this._tr("phase_n", phaseCode) : "");
    const pill = on ? (phaseCode && phaseCode !== "0" ? phase : this._name("mode", mode) || this._tr("Running"))
      : this._tr(powered ? this._name("mode", mode) || "On" : done ? "Finished" : "Off");

    // timing: hOn gives start/end timestamps while running; remaining_time (whole minutes) is the fallback
    const rem = this._st(`sensor.${dev}_remaining_time`);
    const start = Date.parse(this._val("start_time") || "") || (on ? Date.parse(status.last_changed) : NaN);
    let end = Date.parse(this._val("end_time") || "");
    if (isNaN(end) && on && rem) {
      const key = rem.last_updated + rem.state;
      if (this._remKey !== key) { this._remKey = key; this._remEnd = Date.now() + parseFloat(rem.state) * 60000; }
      end = this._remEnd;
    }

    const T = k => this._tr(k), rows = [[T("Programme"), this._programme(powered), "programme"]];
    if (washer) {
      const t = this._val("temperature"), s = this._val("spin_speed");
      rows.push([T("Temp · Spin"), `${t != null ? t + " °C" : "—"} · ${s != null && s !== "0" ? s + " rpm" : "—"}`, "temp_spin"]);
    } else {
      const dl = this._val("dry_level");
      rows.push([T("Dry level"), this._name("dry_level", dl) || (dl != null ? this._tr("level_n", dl) : "—"), "dry_level"]);
    }
    rows.push([T(on ? "Ends" : "Cycles"), on ? (isNaN(end) ? "—" : hhmm(new Date(end), this._lang)) : this._val("total_programs") ?? "—", "ends"]);
    return { powered, on, done, cool, paused: on && mode === "3", phase, pill, start, end, pct: null, rows,
      canOff: true, canStart: false, door: this._st(`binary_sensor.${dev}_door_status`) };
  }
};

export { HON, RUNNING_MODES, honReader };
