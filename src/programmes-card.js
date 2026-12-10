import { DEFAULTS, setup } from "./config.js";
import { label, pickLang, tr } from "./i18n.js";
import { fmtState, nice, esc } from "./utils.js";
import { PCSS } from "./programmes-style.js";
import { RUNNING_MODES } from "./integrations/hon.js";
import { rvName, rvConn } from "./integrations/revived.js";
import { ltEntities } from "./integrations/localthings.js";

class HonProgrammesCard extends HTMLElement {
  setConfig(c) {
    this._config = setup(c); this._ltOpts = null;
    if (this.isConnected && (!this.shadowRoot || this._hass)) this._build();
  }
  getCardSize() { return 6; }
  connectedCallback() { if (!this.shadowRoot && this._config) this._build(); }
  set hass(h) {
    this._hass = h;
    if (this.shadowRoot && (pickLang(this._config, h) !== this._lang || this._ltChanged())) this._build();   // Home Assistant's language arrives with hass
    if (this._config.integration === "revived" && this.shadowRoot && this._optKey() !== this._opts) this._build();   // the programme list comes from the select
    this._render();
  }
  // LocalThings: the programme list is the cycle select's options, so rebuild when the machine reports a different list
  _ltOptions() {
    const s = this._config.integration === "localthings" && this._hass?.states[this._ltMap()?.cycle];
    return s?.attributes?.options || [];
  }
  _ltChanged() { return this._config.integration === "localthings" && this._ltOptions().join("|") !== this._ltOpts; }
  // a programme's name: yours, else the integration's (LocalThings translates its cycle codes), else made from the hOn key
  _label(k) {
    const c = this._config;
    if (c.integration !== "localthings") return this._name(k);   // hOn, SmartThings, hon-revived
    const s = this._hass?.states[this._ltMap()?.cycle], shown = s ? fmtState(this._hass, s, k) : k;
    return c.names[k] ?? c.names[shown] ?? shown;
  }
  _tr(key, ...a) { return tr(this._lang, key, ...a); }
  // LocalThings: this machine's entities by translation_key, worked out again only when the entity registry changes
  _ltMap() {
    const h = this._hass;
    if (this._ltSrc !== h?.entities || this._ltDevs !== h?.devices || this._ltCfg !== this._config) {
      this._ltSrc = h?.entities; this._ltDevs = h?.devices; this._ltCfg = this._config; this._lt = ltEntities(h, this._config);
    }
    return this._lt;
  }
  _title() { return this._config.ownTitle ? this._config.title : this._tr(this._config.title); }
  _sel$() { return this._hass?.states[`select.${this._config.entity}_program`]; }
  _optKey() { return (this._sel$()?.attributes?.options || []).join(); }
  _name(k) {
    const c = this._config;
    return c.integration === "revived" ? rvName(this._hass || {}, this._sel$(), k, c.names, this._lang) : label(k, c.names, this._lang);
  }

  _build() {
    const c = this._config, rv = c.integration === "revived", lt = c.integration === "localthings";
    const lang = this._lang = pickLang(c, this._hass), T = k => esc(this._tr(k));
    // hon-revived: the programmes the program select offers. LocalThings: every cycle the machine offers; as buttons,
    // or behind "All programmes" when you pick favourites
    const opts = rv ? this._sel$()?.attributes?.options || [] : lt ? this._ltOptions() : null;
    this._opts = rv ? this._optKey() : null;
    if (lt) this._ltOpts = opts.join("|");
    const all = rv ? (c.programmes ? c.programmes.filter(k => opts.includes(k)) : opts) : lt ? (c.favourites ? opts : []) : c.programmes || [];
    const favs = lt ? (c.favourites ? c.favourites.map(String).filter(k => opts.includes(k) || !opts.length) : opts)
      : (c.favourites || DEFAULTS[c.appliance].favourites).filter(k => !rv || opts.includes(k)), title = this._title();
    const name = k => this._label(k), btn = k => `<button class="prog" data-k="${esc(k)}">${esc(name(k))}</button>`;
    const r = this.shadowRoot || this.attachShadow({ mode: "open" });
    if (c.integration === "smartthings" || c.integration === "lgthinq" || (rv && !opts.length)) {
      // SmartThings and LG ThinQ don't give Home Assistant the cycle list, so there's nothing to pick from here
      r.innerHTML = `<style>${PCSS}</style><ha-card style="--c:${esc(c.colour)}">
        <div class="head"><span>${esc(this._tr("progs_title", title))}</span></div>
        <div class="note">${esc(this._tr(rv ? "rv_none" : c.integration === "lgthinq" ? "lg_note" : "st_note", title))}</div></ha-card>`;
      return;
    }
    const cols = Math.min(6, Math.max(0, parseInt(c.columns, 10) || 0));
    const look = [c.compact ? "compact" : "", cols ? "cols" : ""].join(" ").trim();
    r.innerHTML = `<style>${PCSS}</style><ha-card class="${look}" lang="${esc(lang)}" style="--c:${esc(c.colour)}${cols ? `;--cols:${cols}` : ""}">
      <div class="head"><span>${esc(this._tr("progs_title", title))}</span><button class="small" id="more" ${all.length ? "" : "hidden"}>${T("All programmes")}</button></div>
      <div class="note" id="note" hidden></div>
      <div class="grid" id="favs">${favs.map(btn).join("")}</div>
      <div class="all" id="all" hidden><input id="q" type="search" placeholder="${esc(this._tr("search", all.length))}">
        <div class="grid" id="list">${[...all].sort((x, y) => name(x).localeCompare(name(y))).map(btn).join("")}</div></div>
      <div class="confirm" id="confirm" hidden><span id="ask"></span>
        <button class="small" id="no">${T("Cancel")}</button><button class="small go" id="yes">${T("Start")}</button></div>
    </ha-card>`;
    r.getElementById("more").addEventListener("click", () => {
      const a = r.getElementById("all"); a.hidden = !a.hidden;
      r.getElementById("more").textContent = this._tr(a.hidden ? "All programmes" : "Favourites only");
    });
    r.getElementById("q").addEventListener("input", e => {
      const q = e.target.value.toLowerCase();
      r.querySelectorAll("#list .prog").forEach(b => { b.hidden = !b.textContent.toLowerCase().includes(q); });
    });
    r.querySelectorAll(".prog").forEach(b => b.addEventListener("click", () => this._pick(b.dataset.k)));
    r.getElementById("no").addEventListener("click", () => this._pick(null));
    r.getElementById("yes").addEventListener("click", () => this._start());
    this._render();
  }
  _pick(k) {
    const r = this.shadowRoot;
    if (this._config.integration === "revived") return this._rvPick(k);
    if (k && (this._running || !this._remote)) {
      r.getElementById("note").animate([{ transform: "scale(1)" }, { transform: "scale(1.03)" }, { transform: "scale(1)" }], 300);
      return;
    }
    this._sel = k;
    r.querySelectorAll(".prog").forEach(b => b.classList.toggle("sel", b.dataset.k === k));
    r.getElementById("confirm").hidden = !k;
    if (k) r.getElementById("ask").textContent = this._tr("start_q", this._label(k), this._title());
  }
  // hon-revived: the start switch runs whatever select.<entity>_program holds (not the dial), so choose it there, check it really
  // changed, show what will be sent, and only then start, once. Choosing on its own sends nothing to the machine.
  _say(text) { const n = this.shadowRoot.getElementById("note"); this._err = !!text; n.hidden = !text; n.textContent = text || ""; }
  _rvBlock() {
    const h = this._hass, dev = this._config.entity, name = this._title(), st = id => h.states[id]?.state;
    if (this._running) return this._tr("rv_running", name);
    if (st(`binary_sensor.${dev}_door_open`) === "on") return this._tr("rv_door", name);
    if (st(`sensor.${dev}_machine_status`) !== "ready" || rvConn(h, dev)?.state === "off") return this._tr("rv_notready", name);
    if (!this._remote || st(this._rvSwitch()) !== "off") return this._tr("remote_off", name);
    return "";
  }
  _rvSwitch() { return `switch.${this._config.entity}_${this._config.appliance === "dryer" ? "tumble_dryer" : "washing_machine"}`; }
  _rvSettings() {
    const h = this._hass, dev = this._config.entity, out = [], unit = { temperature: " °C", spin: " rpm", drying_time: " min" };
    for (const k of this._config.appliance === "dryer" ? ["drying_level", "drying_time"] : ["temperature", "spin"]) {
      const e = h.states[`select.${dev}_${k}`], v = e?.state;
      if (!v || ["unknown", "unavailable", "no_dry"].includes(v)) continue;
      let t = /^\d+$/.test(v) ? v + (unit[k] || "") : nice(v);
      if (!/^\d+$/.test(v)) try { t = h.formatEntityState?.(e) || t; } catch (x) {}
      out.push(t);
    }
    const d = parseFloat(h.states[`number.${dev}_delay_start`]?.state);
    if (d > 0) out.push(this._tr("rv_delay", d));
    return out.join(" · ");
  }
  _rvShow(k) {
    const r = this.shadowRoot; this._sel = k;
    r.querySelectorAll(".prog").forEach(b => b.classList.toggle("sel", b.dataset.k === k));
    r.getElementById("confirm").hidden = !k;
    if (k) { const s = this._rvSettings(); r.getElementById("ask").textContent = this._tr("start_q", this._name(k), this._title()) + (s ? ` (${s})` : ""); }
  }
  async _rvWait(test, ms) {
    for (const end = Date.now() + ms; Date.now() < end;) { if (test()) return true; await new Promise(x => setTimeout(x, 250)); }
    return test();
  }
  async _rvPick(k) {
    if (this._busy) return;
    this._rvShow(null);
    if (!k) return;
    const why = this._rvBlock(), id = `select.${this._config.entity}_program`;
    if (why) return this._say(why);
    this._busy = true; this._say(this._tr("rv_choosing", this._name(k)));
    let ok = false;
    try {
      if (this._sel$()?.state !== k) await this._hass.callService("select", "select_option", { option: k }, { entity_id: id });
      ok = await this._rvWait(() => this._sel$()?.state === k, 8000);
      if (ok) await new Promise(x => setTimeout(x, 600));   // its temperature, spin or drying level arrive with it
    } catch (e) {}
    this._busy = false;
    if (!ok || this._sel$()?.state !== k) return this._say(this._tr("rv_nochoose", this._name(k)));
    this._say(""); this._rvShow(k); this._render();
  }
  async _rvStart() {
    const k = this._sel, name = this._title();
    if (this._busy || !k) return;
    const why = this._rvBlock(), same = this._sel$()?.state === k;
    this._rvShow(null);
    if (why) return this._say(why);
    if (!same) return this._say(this._tr("rv_changed"));
    this._busy = true; this._say(this._tr("rv_starting", name));
    const started = () => !["ready", "unknown", "unavailable", undefined].includes(this._hass.states[`sensor.${this._config.entity}_machine_status`]?.state);
    try {
      await this._hass.callService("switch", "turn_on", {}, { entity_id: this._rvSwitch() });
      try { localStorage.setItem(`hon-rv-started-${this._config.entity}`, JSON.stringify({ k, at: Date.now() })); } catch (e) {}
      this._say(await this._rvWait(started, 60000) ? "" : this._tr("rv_slow", name));
    } catch (e) { this._say(this._tr("start_err", e.message || e)); }
    this._busy = false; this._render();
  }
  async _start() {
    if (this._config.integration === "revived") return this._rvStart();
    const k = this._sel, c = this._config, dev = this._hass?.entities?.[`binary_sensor.${c.entity}_status`]?.device_id;
    this._pick(null);
    if (!k) return;
    const n = this.shadowRoot.getElementById("note");
    if (c.integration === "localthings") {
      // pick the cycle, then press Start; the machine uses that cycle's own default temperature, spin and options
      const lt = this._ltMap();
      if (!lt?.cycle || !lt.start) { n.hidden = false; n.textContent = this._tr("no_device"); this._err = true; return; }
      try {
        await this._hass.callService("select", "select_option", { entity_id: lt.cycle, option: k });
        await this._hass.callService("button", "press", { entity_id: lt.start });
      } catch (e) { n.hidden = false; n.textContent = this._tr("start_err", e.message || e); this._err = true; }
      return;
    }
    if (!dev) { n.hidden = false; n.textContent = this._tr("no_device"); this._err = true; return; }
    try {
      await this._hass.callService("hon", "start_program", { program: k }, { device_id: dev });
      try { localStorage.setItem(`hon-started-${c.entity}`, JSON.stringify({ k, at: Date.now() })); } catch (e) {}
    } catch (e) { n.hidden = false; n.textContent = this._tr("start_err", e.message || e); this._err = true; }
  }
  _render() {
    const r = this.shadowRoot, h = this._hass; if (!r || !h || !r.getElementById("note")) return;
    if (this._config.integration === "revived") return this._rvRender();
    const dev = this._config.entity, lt = this._config.integration === "localthings" ? this._ltMap() || {} : null;
    const running = lt ? ["active", "pause"].includes(h.states[lt.machine_state]?.state)
      : h.states[`binary_sensor.${dev}_status`]?.state === "on" && RUNNING_MODES.includes(h.states[`sensor.${dev}_mode`]?.state);
    this._remote = h.states[lt ? lt.remote_control : `binary_sensor.${dev}_remote_control`]?.state === "on";
    this._running = running;
    const n = r.getElementById("note"), name = this._title();
    if (!this._err || running) {
      this._err = false;
      n.hidden = !running && this._remote;
      n.textContent = this._tr(running ? "running_note" : "remote_off", name);
    }
    if (running) this._pick(null);
  }
}
Object.assign(HonProgrammesCard.prototype, {
  _rvRender() {
    const h = this._hass, dev = this._config.entity, r = this.shadowRoot, name = this._title(), n = r.getElementById("note");
    this._remote = h.states[`binary_sensor.${dev}_remote_control_enabled`]?.state === "on";
    this._running = ["running", "pause", "scheduled", "ending"].includes(h.states[`sensor.${dev}_machine_status`]?.state);
    if (this._sel && (this._running || this._sel$()?.state !== this._sel)) this._rvShow(null);   // started elsewhere, or someone chose another programme
    else if (this._sel) this._rvShow(this._sel);                                               // keep the settings in the question up to date
    r.querySelectorAll(".prog").forEach(b => { b.disabled = !!this._busy; });
    r.getElementById("yes").disabled = !!this._busy;
    if (this._busy) return;
    if (!this._err || this._running) {
      this._err = false;
      const off = rvConn(h, dev)?.state === "off";
      n.textContent = this._running ? this._tr("rv_running", name) : off ? this._tr("rv_notready", name) : this._remote ? "" : this._tr("remote_off", name);
      n.hidden = !n.textContent;
    }
  },
});

export { HonProgrammesCard };
