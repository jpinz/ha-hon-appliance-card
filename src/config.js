import { FINISH_NAMES } from "./assets.js";

const DEFAULTS = {
  washer: { entity: "washing_machine", title: "Washer", colour: "#4fb3ff",
            favourites: ["iot_wash_cotton", "eco_40_60_new_energy_label", "iot_wash_mixed", "iot_wash_synthetic", "iot_wash_delicate", "iot_wash_wool",
                         "iot_wash_bed_linen", "allergy_care", "iot_wash_rapid_14", "iot_wash_rapid_30", "rinse", "drain_spin"] },
  dryer:  { entity: "tumble_dryer", title: "Dryer", colour: "#ffb44f",
            favourites: ["iot_dry_cotton", "eco", "iot_dry_mixed", "iot_dry_synthetics", "iot_dry_delicates", "iot_dry_wool",
                         "iot_dry_easy_iron_cotton", "iot_dry_bed_linen", "iot_dry_duvet", "iot_dry_rapid_30", "all_in_one", "relax_creases"] },
};
const INTEGRATIONS = { hon: "hon", smartthings: "smartthings", samsung: "smartthings", "hon-revived": "revived", hon_revived: "revived", localthings: "localthings",
  lg_thinq: "lgthinq", "lg-thinq": "lgthinq", lgthinq: "lgthinq", thinq: "lgthinq", lg: "lgthinq" };
function setup(c) {
  if (!DEFAULTS[c.appliance]) throw new Error("appliance must be washer or dryer");
  const d = DEFAULTS[c.appliance], integration = INTEGRATIONS[String(c.integration || "hon").toLowerCase()];
  if (!integration) throw new Error("integration must be hon, smartthings, hon-revived, localthings or lg_thinq");
  const entity = c.entity || (integration === "smartthings" ? c.appliance : ["localthings", "lgthinq"].includes(integration) ? "" : d.entity);
  return { ...c, integration, entity, title: c.name || d.title, ownTitle: !!c.name, colour: c.colour || d.colour,
    style: c.style === "drawn" ? "drawn" : "photo", images: c.images ? c.images.replace(/\/?$/, "/") : "",
    finish: FINISH_NAMES[String(c.finish || "").toLowerCase()] || "white",
    names: c.names && typeof c.names === "object" ? Object.fromEntries(Object.entries(c.names).map(([k, v]) => [String(k), String(v)])) : {} };
}


export { DEFAULTS, setup };
