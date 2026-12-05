// Brief rules, shared by the Studio server and the call sheet in the browser,
// so a brief that passes on screen is the brief the server accepts.
// F/S 02 limits come from the engine's field table.
import { fields } from "./calculator.js";
const limit = (k) => fields.find((f) => f[0] === k).slice(3, 5);
export const SPECS = {
  FS02: {
    width: [1600, 2800],
    height: limit("height"),
    depth: limit("wing"),
    desktop: limit("desktop"),
    drawers: limit("drawers"),
    shelves: limit("shelves"),
    trays: limit("trays"),
  },
  // Imported design: overall sizes for the quotation, wide limits.
  CUSTOM: {
    width: [100, 12000],
    height: [50, 4000],
    depth: [50, 3000],
    desktop: [0, 2000],
    drawers: [0, 100],
    shelves: [0, 100],
    trays: [0, 100],
  },
  FS01: {
    width: [600, 4800],
    height: [200, 2300],
    depth: [180, 750],
    desktop: [0, 1500],
    drawers: [0, 8],
    shelves: [0, 10],
    trays: [0, 8],
  },
};
const LABELS = {
  width: "overall width",
  height: "height",
  depth: "depth",
  desktop: "worktop height",
  drawers: "drawers",
  shelves: "shelves",
  trays: "paper dividers",
};
const FS02_LABELS = { height: "side bay height", depth: "side bay depth" };
const COUNTS = ["drawers", "shelves", "trays"];
export const TEXT = ["material", "finish", "storage", "hardware", "budget", "install", "notes"];
export const label = (product, k) =>
  (product === "FS02" && FS02_LABELS[k]) || LABELS[k] || k;
// Every problem with a brief, first one first: [{ field, message }].
export function briefProblems(b) {
  if (!b || typeof b !== "object" || Array.isArray(b))
    return [{ field: "", message: "Brief missing" }];
  const out = [],
    add = (field, message) => out.push({ field, message }),
    spec = SPECS[b.product];
  if (!spec) return [{ field: "product", message: "Choose a product" }];
  for (const [k, [min, max]] of Object.entries(spec))
    if (!Number.isInteger(b[k]) || b[k] < min || b[k] > max)
      add(k, "Check " + label(b.product, k) + ": " + min + "–" + max + (COUNTS.includes(k) ? "" : " mm"));
  for (const k of TEXT)
    if (typeof b[k] !== "string" || b[k].length > 1200)
      add(k, "Check " + k + " (text up to 1,200 characters)");
  if (typeof b.material === "string" && !b.material.trim())
    add("material", "Confirm material and lighting");
  if (typeof b.led !== "boolean") add("led", "Confirm material and lighting");
  if (typeof b.verified !== "boolean")
    add("verified", "Say whether the measurements are confirmed");
  if (b.wall != null && (typeof b.wall !== "string" || b.wall.length > 200))
    add("wall", "Check wall");
  return out;
}
