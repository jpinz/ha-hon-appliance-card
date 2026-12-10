// hOn appliance cards for Home Assistant - washer + tumble dryer (Haier, Candy, Hoover) via the hOn integration.
// By My Media Build: https://mymediabuild.uk  (guide: https://mymediabuild.uk/home-assistant-washer-dryer-card/)
// Free and open source, GPL-3.0-or-later. If it's useful, you can buy me a coffee: https://buymeacoffee.com/bobgreggr
//
//   type: custom:hon-appliance-card       the machine, with a progress ring round the door, the time on its display,
//   appliance: washer                     the programme, temperature/spin or dry level and the end time. Pause, Resume,
//                                         Standby and Off buttons appear when Remote Control is on.
//   type: custom:hon-programmes-card      favourite programmes as buttons; tap one, confirm, and it starts.
//   appliance: dryer
//
// Samsung washers and dryers work too, through Home Assistant's SmartThings integration: add  integration: smartthings
// (status, phase, time left, progress ring, Pause / Resume / Stop / Start / Off; the programmes card is hOn only).
// Or, without the cloud, through LocalThings (github.com/mbillow/localthings): add  integration: localthings
// (everything above, plus the programmes card, which lists the machine's own cycles).
// LG washers and dryers (including WashTower and WashCombo) work through Home Assistant's LG ThinQ integration: add  integration: lg_thinq
// (status, phase, time left, progress ring, Start / Pause / Resume / Off; the programmes card isn't available).
//
// Options (both cards):
//   appliance: washer | dryer             required
//   integration: hon | smartthings | hon-revived | localthings | lg_thinq   default hon (hon-revived: start programmes, no Pause / Resume buttons yet)
//   entity: washing_machine               the start of your entity IDs (binary_sensor.<entity>_status, sensor.<entity>_mode, ...)
//                                         defaults: washing_machine for the washer, tumble_dryer for the dryer
//                                         (smartthings: washer / dryer, i.e. sensor.<entity>_machine_state, select.<entity>, ...)
//                                         (localthings, lg_thinq: optional, any of the machine's entity IDs or the start of one)
//   device: Washer                        localthings and lg_thinq only, optional: the device's name or id in Home Assistant
//   name: Washer                          card title
//   colour: "#4fb3ff"                     accent colour
//   language: de                          en, de, fr, it, es, nl, pl or pt (default: Home Assistant's language, else English)
//   names:                                your own programme names, by programme key or by the name the card shows, e.g.
//     iot_wash_cotton: Baumwolle            (buttons, search, the "Start ...?" question and the Programme line)
//     Mixed: Mischwäsche
// Appliance card only:   max_width: 380px
//                        rows: [status, ends]    which lines show under the drum (default all): programme, temp_spin, dry_level, status, ends
//                        style: photo | drawn    photo (default) = built-in H-WASH 500 / H-DRY 500 style illustrations; drawn = a simple built-in drawing
//                        finish: white | graphite | black    colour of the built-in machines (default white)
//                        images: /local/myimg/    optional: your own washer.svg, dryer.svg and laundry-drum.webp (built-in pictures otherwise)
// Programmes card only:  compact: true                        smaller buttons, so more fit side by side
//                        columns: 2                           a fixed number of button columns (1 to 6)
//                        favourites: [iot_wash_cotton, ...]   programme keys (hon.start_program's "program" values)
//                        programmes: [...]                    optional full list for the "All programmes" search


import { HonApplianceCard } from "./appliance-card.js";
import { HonProgrammesCard } from "./programmes-card.js";

const HON_CARD_VERSION = "2.5.0";

// each name is only registered if it's free, so a second copy (e.g. the blog download plus HACS) can't stop the page with an error
if (!customElements.get("hon-appliance-card")) customElements.define("hon-appliance-card", HonApplianceCard);
window.customCards = window.customCards || [];
if (!window.customCards.some(c => c.type === "hon-appliance-card"))
  window.customCards.push({ type: "hon-appliance-card", name: "hOn appliance", description: "Washer/dryer with a progress ring round the door" });

if (!customElements.get("hon-programmes-card")) customElements.define("hon-programmes-card", HonProgrammesCard);
if (!window.customCards.some(c => c.type === "hon-programmes-card"))
  window.customCards.push({ type: "hon-programmes-card", name: "hOn programmes", description: "Start washer/dryer programmes" });
console.info(`%c HON-APPLIANCE-CARD %c v${HON_CARD_VERSION} `, "background:#4fb3ff;color:#000;font-weight:700", "background:#222;color:#fff");
