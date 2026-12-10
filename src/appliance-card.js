import { honImg } from "./assets.js";
import { setup } from "./config.js";
import { pickLang, tr } from "./i18n.js";
import { fmt, nice, esc } from "./utils.js";
import { GEOM, machineSVG, CSS } from "./appliance-appearance.js";
import { HON, honReader } from "./integrations/hon.js";
import { smartthingsReader } from "./integrations/smartthings.js";
import { revivedReader } from "./integrations/revived.js";
import { ltEntities, localthingsReader } from "./integrations/localthings.js";
import { lgEntities, lgReader } from "./integrations/lg.js";

class HonApplianceCard extends HTMLElement {
  // rows: [status, ends] - which lines the box under the drum shows (default all): programme, temp_spin, dry_level, status, ends (= Cycles when off)
  _rowsShown(rows) {
    const w = this._config && this._config.rows; if (!Array.isArray(w) || !w.length) return rows;
    const alias = { cycles: "ends", drying: "dry_level", dry: "dry_level", temp: "temp_spin", spin: "temp_spin" };
    const want = new Set(w.map(x => { const k = String(x).toLowerCase().trim(); return alias[k] || k; }));
    return rows.filter(r => want.has(r[2]));
  }
  setConfig(c) {
    this._config = setup(c);
    // rebuild when the config changes later too (the dashboard editor's preview), e.g. a new finish or images
    if (this.isConnected && (!this.shadowRoot || this._hass)) { this._build(); this._render(); }
  }
  getCardSize() { return 10; }
  connectedCallback() {
    if (!this.shadowRoot && this._config) { this._build(); this._render(); }
    clearInterval(this._tick); this._tick = setInterval(() => this._time(), 1000);
  }
  disconnectedCallback() { clearInterval(this._tick); }
  set hass(h) {
    this._hass = h; if (!this.shadowRoot) return;
    if (pickLang(this._config, h) !== this._lang) this._build();   // Home Assistant's language arrives with hass
    this._render();
  }
  _tr(key, ...a) { return tr(this._lang, key, ...a); }
  // LocalThings / LG ThinQ: this machine's entities by translation_key, worked out again only when the entity registry changes
  _ltMap() {
    const h = this._hass;
    if (this._ltSrc !== h?.entities || this._ltDevs !== h?.devices || this._ltCfg !== this._config) {
      this._ltSrc = h?.entities; this._ltDevs = h?.devices; this._ltCfg = this._config;
      this._lt = (this._config.integration === "lgthinq" ? lgEntities : ltEntities)(h, this._config);
    }
    return this._lt;
  }
  // the card name: your own, else "Washer"/"Dryer" in the card's language
  _title() { return this._config.ownTitle ? this._config.title : this._tr(this._config.title); }

  _build() {
    const c = this._config, dryer = c.appliance === "dryer", g = GEOM[c.style][c.appliance];
    const T = k => esc(this._tr(k)); this._lang = pickLang(c, this._hass);
    const r = this.shadowRoot || this.attachShadow({ mode: "open" });
    r.innerHTML = `<style>${CSS}</style>
    <ha-card class="${c.appliance} ${c.style}" style="--c:${esc(c.colour)}">
      <div class="head"><span class="name">${esc(this._title())}</span><span class="pill" id="pill">${T("Off")}</span></div>
      <div class="ctl" id="ctl" hidden>
        <button id="start" hidden><ha-icon icon="mdi:play"></ha-icon>${T("Start")}</button>
        <button id="pause"><ha-icon icon="mdi:pause"></ha-icon>${T("Pause")}</button>
        <button id="resume"><ha-icon icon="mdi:play"></ha-icon>${T("Resume")}</button>
        <button id="standby"><ha-icon icon="mdi:stop"></ha-icon>${T(c.integration === "hon" ? "Standby" : "Stop")}</button>
        <button id="off"><ha-icon icon="mdi:power"></ha-icon>${T("off_btn")}</button>
      </div>
      <div class="ask" id="ask" hidden><span id="askT"></span><button id="askNo">${T("Cancel")}</button><button class="go" id="askYes">${T("Yes")}</button></div>
      <div class="err" id="err"></div>
      <div class="pic" id="pic" style="--ratio:${g.ratio};--drum:url('${esc(honImg(c, "laundry-drum.webp"))}');${c.max_width ? `--maxw:${esc(c.max_width)}` : ""}">
        ${c.style === "photo" ? `<img class="machine" src="${esc(honImg(c, dryer ? "dryer.svg" : "washer.svg"))}" alt="">` : machineSVG(dryer)}
        <div class="at glass" style="left:${g.glass.x}%;top:${g.glass.y}%;width:${g.glass.w}%;height:${g.glass.h * (c.style === "drawn" ? 1.4 * 100 / 140 : 1)}%;border-radius:${g.glass.r}">
          <div class="fx"><div class="load"></div><div class="${dryer ? "heat" : "water"}"></div></div>
          <div class="shine"></div>
          <div class="phase" id="phase"></div>
        </div>
        <div class="at ring" style="left:${g.ring.x}%;top:${g.ring.y}%;width:${g.ring.d}%">
          <svg viewBox="0 0 100 100"><circle class="track" cx="50" cy="50" r="48" pathLength="100"/>
            <circle class="bar" id="bar" cx="50" cy="50" r="48" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/></svg>
        </div>
        <div class="lcd" style="left:${g.lcd.x}%;top:${g.lcd.y}%;width:${g.lcd.w}%;height:${g.lcd.h}%"><span class="t" id="lcd">--:--</span><span class="s" id="lcdS"></span></div>
        <div class="at icon" id="wifi" style="left:${g.wifi.x}%;top:${g.wifi.y}%" title="${T("Remote control")}"><ha-icon icon="mdi:wifi"></ha-icon></div>
        <div class="at icon" id="door" style="left:${g.door.x}%;top:${g.door.y}%"><ha-icon icon="mdi:lock-open-variant"></ha-icon></div>
        <div class="panel" id="rows"></div>
      </div>
    </ha-card>`;
    // actions: start / pause / resume / standby (cycle cancelled, machine stays on) / off. _send maps them to each integration.
    r.getElementById("start").addEventListener("click", () => this._send("start"));
    r.getElementById("pause").addEventListener("click", () => this._send("pause"));
    r.getElementById("resume").addEventListener("click", () => this._send("resume"));
    r.getElementById("standby").addEventListener("click", () => this._ask("standby"));
    r.getElementById("off").addEventListener("click", () => this._ask("off"));
    r.getElementById("askNo").addEventListener("click", () => this._ask(null));
    r.getElementById("askYes").addEventListener("click", () => {
      const what = this._asking; this._ask(null);
      if (what) this._send(what);
    });
    r.getElementById("pic").addEventListener("click", () => this.dispatchEvent(new CustomEvent("hass-more-info",
      { detail: { entityId: this._mainId() }, bubbles: true, composed: true })));
  }

  _mainId() {
    const c = this._config;
    if (c.integration === "localthings") return this._ltMap()?.machine_state;
    if (c.integration === "lgthinq") return this._ltMap()?.current_state;
    return c.integration === "smartthings" ? `sensor.${c.entity}_machine_state` : c.integration === "revived" ? `sensor.${c.entity}_machine_status` : `binary_sensor.${c.entity}_status`;
  }
  _remoteId() {
    const c = this._config;
    if (c.integration === "lgthinq") return this._ltMap()?.remote_control_enabled;
    return c.integration === "localthings" ? this._ltMap()?.remote_control : `binary_sensor.${c.entity}_remote_control${c.integration === "revived" ? "_enabled" : ""}`;
  }
  _ask(what) {
    const r = this.shadowRoot, name = this._title(); this._asking = what;
    r.getElementById("ask").hidden = !what;
    if (what) r.getElementById("askT").textContent = what === "off" ? this._tr("ask_off", name, !!this._t?.on)
      : this._tr(this._config.integration === "hon" ? "ask_standby" : "ask_stop", name);
  }
  async _send(action) {
    const r = this.shadowRoot, c = this._config, h = this._hass;
    if (c.integration === "revived") return;   // status only: never sends anything to the machine
    r.getElementById("err").textContent = "";
    try {
      if (c.integration === "localthings") {
        // LocalThings has a button per command: start (also resumes a paused cycle), pause and stop; power is a switch
        const lt = this._ltMap();
        if (!lt) { r.getElementById("err").textContent = this._tr("no_device"); return; }
        if (action === "off") await h.callService("switch", "turn_off", { entity_id: lt.power_switch });
        else await h.callService("button", "press", { entity_id: lt[{ start: "start", resume: "start", pause: "pause", standby: "stop" }[action]] });
        return;
      }
      if (c.integration === "lgthinq") {
        // the operation select: start (also resumes), stop (pauses the cycle), power_off; or the power switch for Off
        const lg = this._ltMap();
        if (!lg) { r.getElementById("err").textContent = this._tr("no_device"); return; }
        if (action === "off" && lg.operation_power) await h.callService("switch", "turn_off", { entity_id: lg.operation_power });
        else await h.callService("select", "select_option",
          { entity_id: lg.operation_mode, option: { start: "start", resume: "start", pause: "stop", off: "power_off" }[action] });
        return;
      }
      if (c.integration === "smartthings") {
        // the operating-state select (run / pause / stop) needs Remote Control; power is the device's switch
        if (action === "off") await h.callService("switch", "turn_off", { entity_id: `switch.${c.entity}` });
        else await h.callService("select", "select_option",
          { entity_id: `select.${c.entity}`, option: { start: "run", resume: "run", pause: "pause", standby: "stop" }[action] });
        return;
      }
      // hOn: set_mode 3 = pause, 2 = resume, 1 = standby; turn_off = power off
      const dev = h?.entities?.[`binary_sensor.${c.entity}_status`]?.device_id;
      if (!dev) { r.getElementById("err").textContent = this._tr("no_device"); return; }
      if (action === "off") await h.callService("hon", "turn_off", { device: dev });
      else await h.callService("hon", "set_mode", { device: dev, mode: { pause: "3", resume: "2", standby: "1" }[action] });
    } catch (e) { r.getElementById("err").textContent = this._tr("send_err", e.message || e); }
  }

  _st(id) { const s = this._hass?.states[id]; return s && !["unknown", "unavailable", ""].includes(s.state) ? s : null; }
  _val(k) { return this._st(`sensor.${this._config.entity}_${k}`)?.state ?? null; }
  _name(kind, v) { const n = v == null ? null : HON[this._config.appliance]?.[kind]?.[v]; return n == null ? null : this._tr(n); }

  _render() {
    const r = this.shadowRoot, h = this._hass; if (!r || !h) return;
    const which = this._config.integration;
    const s = which === "lgthinq" ? this._readLG() : which === "localthings" ? this._readLT() : which === "smartthings" ? this._readST() : which === "revived" ? this._readRevived() : this._readHon();
    const { powered, on, done, cool } = s;
    const card = r.querySelector("ha-card");
    card.classList.toggle("on", on); card.classList.toggle("off", !on && !done);
    card.classList.toggle("fin", done); card.classList.toggle("cool", cool);

    const pill = r.getElementById("pill");
    pill.className = "pill" + (cool ? " cool" : on ? " run" : done ? " done" : "");
    pill.textContent = s.pill;
    r.getElementById("phase").textContent = done ? this._tr("Finished") : s.phase;
    this._t = { on, done, start: s.start, end: s.end, pct: s.pct, ready: powered && !on && !done, hold: s.hold, floor: s.floor || 0 };

    const wifi = this._st(this._remoteId())?.state === "on";
    const paused = on && s.paused;
    r.getElementById("ctl").hidden = !powered || !wifi || !!s.noControls;   // the machine ignores remote commands unless Remote Control is on
    r.getElementById("start").hidden = !s.canStart;
    r.getElementById("pause").hidden = !on || paused || s.canPause === false;
    r.getElementById("resume").hidden = !paused;
    r.getElementById("standby").hidden = !on || s.canStop === false;
    r.getElementById("off").hidden = !s.canOff;
    if (!powered) this._ask(null);
    r.getElementById("wifi").classList.toggle("lit", wifi && !s.idle);
    const door = r.getElementById("door"), doorSensor = s.door;
    if (!doorSensor) {
      // no door sensor (most washers): the door is locked while a cycle is under way
      const locked = s.locked ?? on;
      door.querySelector("ha-icon").setAttribute("icon", locked ? "mdi:lock" : "mdi:lock-open-variant");
      door.classList.toggle("lit", locked); door.title = this._tr(locked ? "Door locked (cycle running)" : "Door unlocked");
    } else {
      const open = doorSensor.state === "on";
      door.querySelector("ha-icon").setAttribute("icon", open ? "mdi:door-open" : on ? "mdi:lock" : "mdi:door-closed");
      door.classList.toggle("lit", on && !open); door.title = this._tr(open ? "Door open" : "Door closed");
    }

    r.getElementById("rows").innerHTML = this._rowsShown(s.rows).map(([k, x]) => `<div class="row"><span>${k}</span><span>${esc(x)}</span></div>`).join("");
    this._time();
  }

  _time() {
    const r = this.shadowRoot, t = this._t; if (!r || !t) return;
    const now = t.hold || Date.now(), end = t.floor ? Math.max(t.end, now + t.floor) : t.end, left = isNaN(end) ? NaN : (end - now) / 1000;
    let pct = 0;
    if (t.done) pct = 100;
    else if (t.on && t.pct != null) pct = Math.min(100, Math.max(0, t.pct));   // the machine reports its own progress (SmartThings)
    else if (t.on && !isNaN(t.start) && !isNaN(end) && end > t.start) pct = Math.min(100, Math.max(0, (now - t.start) / (end - t.start) * 100));
    const bar = r.getElementById("bar"); bar.style.strokeDashoffset = String(100 - pct); bar.style.opacity = pct > 0 ? 1 : 0;
    // switched on but not started: show the selected programme's length, like the machine does
    r.getElementById("lcd").textContent = (t.on || t.ready) && !isNaN(left) ? fmt(t.ready ? Math.round(left / 60) * 60 : left)
      : t.done ? this._tr("End") : "--:--";
    r.getElementById("lcdS").textContent = t.on ? `${Math.round(pct)}%` : t.ready ? this._tr("Ready") : "";
  }
}

Object.assign(HonApplianceCard.prototype, honReader, smartthingsReader, revivedReader, localthingsReader, lgReader);

export { HonApplianceCard };
