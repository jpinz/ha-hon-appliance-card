const PCSS = `
ha-card { display:block; background:var(--hon-card-bg,#2a2a2a); border:1px solid #ffffff0f; border-radius:16px; box-shadow:none; padding:12px 14px 14px;
  color:#ececec; font-family:var(--hon-font,system-ui,-apple-system,"Segoe UI",sans-serif); }
.head { display:flex; align-items:center; gap:8px; margin-bottom:10px; font-weight:600; font-size:16px; }
.head button { margin-left:auto; }
.head button[hidden] { display:none; }
.note { font-size:12.5px; color:#ffb44f; background:#4a341733; border:1px solid #ffb44f33; border-radius:10px; padding:6px 10px; margin-bottom:10px; }
.note[hidden] { display:none; }
.grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(118px,1fr)); gap:8px; }
.prog { min-height:46px; padding:6px 8px; border-radius:12px; border:1px solid #ffffff10; background:var(--hon-btn-bg,#333); color:#ececec;
  font:500 13.5px inherit; font-family:inherit; text-align:center; overflow-wrap:anywhere; cursor:pointer; -webkit-tap-highlight-color:transparent; touch-action:manipulation; }
.prog:active, .prog.sel { background:color-mix(in srgb, var(--c) 30%, #333); border-color:var(--c); }
.prog[hidden] { display:none; }
.compact .grid { grid-template-columns:repeat(auto-fill,minmax(88px,1fr)); gap:6px; }
.compact .prog { min-height:34px; padding:4px 2px; hyphens:auto; border-radius:9px; font-size:12px; line-height:1.2; }
.cols .grid { grid-template-columns:repeat(var(--cols),minmax(0,1fr)); }
.small { font:500 13px inherit; font-family:inherit; color:#ececec; background:#3a3a3a; border:none; border-radius:999px; padding:6px 12px; cursor:pointer; }
.all { margin-top:10px; display:grid; gap:8px; }
.all[hidden] { display:none; }
.all input { font:15px inherit; font-family:inherit; color:#ececec; background:#1f1f1f; border:1px solid #ffffff1a; border-radius:10px; padding:9px 12px; }
.all .grid { max-height:300px; overflow-y:auto; }
.confirm { position:sticky; bottom:0; margin-top:10px; display:flex; flex-wrap:wrap; align-items:center; gap:10px; padding:10px 12px; border-radius:12px;
  background:#1f1f1f; border:1px solid var(--c); }
.confirm[hidden] { display:none; }
.confirm span { flex:1 1 150px; font-size:14px; }
#no { margin-left:auto; }
.confirm .go { background:var(--c); color:#000; font-weight:700; }
`;

export { PCSS };
