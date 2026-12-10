const GEOM = {
  photo: {
    washer: { ratio: "600/850", glass: { x: 49.67, y: 41.41, w: 62, h: 43.76, r: "50%" }, ring: { x: 49.67, y: 41.41, d: 79.3 }, lcd: { x: 62.33, y: 1.18, w: 31.83, h: 7.53 },
              wifi: { x: 6, y: 15.3 }, door: { x: 6, y: 74 } },
    dryer:  { ratio: "600/850", glass: { x: 49.67, y: 41.41, w: 64, h: 45.18, r: "50%" }, ring: { x: 49.67, y: 41.41, d: 81.3 }, lcd: { x: 62.67, y: 2.59, w: 31.33, h: 7.76 },
              wifi: { x: 6, y: 16 }, door: { x: 6, y: 70 } },
  },
  drawn: {
    washer: { ratio: "100/140", glass: { x: 50, y: 41.43, w: 56, h: 40, r: "50%" }, ring: { x: 50, y: 41.43, d: 66 }, lcd: { x: 58, y: 3, w: 37, h: 9 },
              wifi: { x: 10, y: 22 }, door: { x: 10, y: 41.43 } },
  },
};
GEOM.drawn.dryer = GEOM.drawn.washer;

// the machine, drawn: 100 x 140 units. Door centre (50, 58), glass radius 28, display at top right.
const machineSVG = dryer => `<svg class="machine" viewBox="0 0 100 140" aria-hidden="true">
  <defs><linearGradient id="body" x1="0" x2="1"><stop offset="0" stop-color="#e9ebee"/><stop offset=".5" stop-color="#f7f8fa"/><stop offset="1" stop-color="#dfe2e6"/></linearGradient>
    <radialGradient id="chrome"><stop offset=".78" stop-color="#9aa1a9"/><stop offset=".9" stop-color="#e6e9ec"/><stop offset="1" stop-color="#8a9198"/></radialGradient></defs>
  <rect x="1" y="1" width="98" height="138" rx="5" fill="url(#body)" stroke="#c4c8cd" stroke-width=".6"/>
  <rect x="1" y="1" width="98" height="20" rx="5" fill="#f3f4f6" stroke="#c4c8cd" stroke-width=".6"/>
  ${dryer ? `<rect x="6" y="6" width="22" height="10" rx="1.6" fill="#e3e6ea" stroke="#b9bec4" stroke-width=".5"/><rect x="12" y="10" width="10" height="2" rx="1" fill="#b9bec4"/>`
          : `<rect x="5" y="5" width="26" height="12" rx="1.6" fill="#e3e6ea" stroke="#b9bec4" stroke-width=".5"/><rect x="12" y="10" width="12" height="2.2" rx="1.1" fill="#b9bec4"/>`}
  <circle cx="44" cy="11" r="6" fill="#d4d8dc" stroke="#aab0b6" stroke-width=".6"/><circle cx="44" cy="11" r="3.6" fill="#eef0f2"/><rect x="43.5" y="6" width="1" height="3" fill="#7d848b"/>
  <circle cx="50" cy="58" r="34" fill="url(#chrome)"/><circle cx="50" cy="58" r="29.5" fill="#2b3036"/>
  <rect x="80" y="54" width="4" height="8" rx="1.4" fill="#aab0b6"/>
  <rect x="1" y="128" width="98" height="11" rx="3" fill="#d5d9dd"/>
  ${dryer ? `<rect x="8" y="130.5" width="20" height="6" rx="1" fill="#c6cbd0"/>` : `<rect x="78" y="130.5" width="14" height="6" rx="1" fill="#c6cbd0"/>`}
</svg>`;

const CSS = `
:host { --fg:#ececec; --muted:#9a9a9a; --ok:#5fd38a; --cool:#6cc8ff; display:block; }
ha-card { display:block; background:var(--hon-card-bg,#2a2a2a); border:1px solid #ffffff0f; border-radius:16px; box-shadow:none; padding:12px 14px 14px;
  color:var(--fg); font-family:var(--hon-font,system-ui,-apple-system,"Segoe UI",sans-serif); }
.head { display:flex; align-items:center; gap:8px; margin-bottom:8px; }
.head .name { font-weight:600; font-size:17px; }
.pill { margin-left:auto; font-size:12px; font-weight:600; padding:3px 10px; border-radius:999px; background:#3a3a3a; color:var(--muted); }
.pill.run { background:color-mix(in srgb, var(--c) 22%, #1f1f1f); color:var(--c); }
.pill.cool { background:#16384a; color:var(--cool); } .pill.done { background:#1c4430; color:var(--ok); }
.pic { position:relative; margin:0 auto; max-width:var(--maxw,440px); cursor:pointer; container-type:inline-size; aspect-ratio:var(--ratio,100/140); }
.pic > img.machine { position:absolute; inset:0; width:100%; height:100%; filter:drop-shadow(0 6px 14px #0008); }
.pic > svg.machine { position:absolute; inset:0; width:100%; height:100%; filter:drop-shadow(0 6px 14px #0008); }
.at { position:absolute; transform:translate(-50%,-50%); }
.glass { overflow:hidden; background:radial-gradient(circle at 35% 30%,#3c454f,#15191d 72%); }
.photo .glass { background:none; }            /* the photo has its own window; only the running drum is drawn over it */
.photo .glass .shine { display:none; }
.glass .fx { position:absolute; inset:0; opacity:0; transition:opacity .6s; }
.on .glass .fx { opacity:1; }
.load { position:absolute; left:50%; top:50%; width:120%; aspect-ratio:1; translate:-50% -50%; border-radius:50%; animation:spin 2.4s linear infinite;
  background:var(--drum) center/cover; filter:blur(1.4px) brightness(.8) contrast(.9) saturate(.75); opacity:.85; }
.dryer .load { animation-duration:3.6s; }
.glass .water { position:absolute; left:-25%; width:150%; height:150%; top:60%; background:#4aa3ff40; border-radius:42%; animation:spin 5s linear infinite; }
.glass .heat { position:absolute; inset:0; border-radius:inherit; background:radial-gradient(circle,#ff9a3c00 40%,#ff9a3c66 100%); animation:pulse 2.4s ease-in-out infinite; }
.cool .glass .heat { background:radial-gradient(circle,#6cc8ff00 40%,#6cc8ff66 100%); }
.glass .shine { position:absolute; inset:0; border-radius:inherit; background:linear-gradient(135deg,#ffffff30 0%,#ffffff08 30%,#ffffff00 45%),radial-gradient(circle,#00000000 55%,#00000080 100%); }
.phase { position:absolute; left:50%; bottom:9%; transform:translateX(-50%); white-space:nowrap; font-weight:700; font-size:clamp(11px,3.2cqw,15px);
  padding:2px 10px; border-radius:999px; background:#000a; color:var(--c); opacity:0; transition:opacity .6s; }
.on .phase, .fin .phase { opacity:1; } .fin .phase { color:var(--ok); } .cool .phase { color:var(--cool); }
.ring { aspect-ratio:1; pointer-events:none; }
.ring svg { width:100%; height:100%; transform:rotate(-90deg); overflow:visible; }
.ring .track { fill:none; stroke:#00000022; stroke-width:2.4; }
.ring .bar { fill:none; stroke:var(--c); stroke-width:2.4; stroke-linecap:round; transition:stroke-dashoffset 1s linear, stroke .6s; filter:drop-shadow(0 0 2px var(--c)); }
.cool .ring .bar { stroke:var(--cool); filter:drop-shadow(0 0 2px var(--cool)); }
.fin .ring .bar { stroke:var(--ok); filter:drop-shadow(0 0 2px var(--ok)); }
.lcd { position:absolute; border-radius:6px; background:#0b0d10ee; display:flex; flex-direction:column; align-items:center; justify-content:center;
  line-height:1; box-shadow:inset 0 0 0 1px #ffffff14; container-type:size; }
.lcd .t { font-family:ui-monospace,"SF Mono",Menlo,monospace; font-weight:600; font-size:44cqh; font-variant-numeric:tabular-nums; color:#ffa53a; }
.lcd .s { font-size:20cqh; color:#9a9a9a; margin-top:3cqh; }
.off .lcd .t { color:#555; } .fin .lcd .t { color:var(--ok); }
.icon { width:9%; aspect-ratio:1; border-radius:50%; display:grid; place-items:center; background:#000a; }
.icon ha-icon { --mdc-icon-size:70%; width:70%; color:#9a9a9a; display:grid; place-items:center; }
.icon.lit ha-icon { color:var(--c); }
.panel { position:absolute; left:10%; right:10%; bottom:9%; min-height:11.5%; box-sizing:border-box; border-radius:12px; background:#1b1d20e6;
  display:grid; align-content:center; gap:3px; padding:6px 12px; font-size:clamp(10px,2.9cqw,13.5px); box-shadow:inset 0 0 0 1px #ffffff12; }
/* narrow cards (e.g. washer and dryer side by side): the box grows up over the drum ring rather than spilling out */
@container (max-width:320px) { .panel { left:6%; right:6%; gap:1px; padding:4px 8px; line-height:1.25; } }
.row { display:flex; justify-content:space-between; gap:10px; }
.row span:first-child { color:var(--muted); }
.row span:last-child { font-weight:500; text-align:right; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.ctl { display:flex; flex-wrap:wrap; gap:8px; margin:-2px 0 10px; }
.ctl[hidden], .ask[hidden] { display:none; }
.ctl button, .ask button { display:flex; align-items:center; gap:6px; font:600 13.5px inherit; font-family:inherit; color:#ececec; background:#3a3a3a; border:none;
  border-radius:999px; padding:8px 14px; cursor:pointer; -webkit-tap-highlight-color:transparent; touch-action:manipulation; }
.ctl button ha-icon, .ask button ha-icon { --mdc-icon-size:18px; }
.ctl button[hidden] { display:none; }
.ctl button:active { background:var(--c); color:#000; }
.ask { display:flex; align-items:center; gap:8px; margin:-2px 0 10px; padding:8px 10px; border-radius:12px; background:#1f1f1f; border:1px solid #ff6b6b66; }
.ask span { flex:1; font-size:13.5px; }
.ask .go { background:#e5484d; color:#fff; }
.err { font-size:12.5px; color:#ff8a8a; margin:-4px 0 8px; }
.err:empty { display:none; }
@keyframes spin { to { transform:rotate(360deg); } }
@keyframes pulse { 50% { opacity:.35; } }
@media (prefers-reduced-motion:reduce) { .load,.water,.heat { animation:none !important; } }
`;


export { GEOM, machineSVG, CSS };
