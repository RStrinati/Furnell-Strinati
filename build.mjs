import {
  readFileSync as read,
  writeFileSync as write,
  mkdirSync,
} from "node:fs";
mkdirSync("dist", { recursive: true });
const page = (name) => read("_engines/" + name + ".html", "utf8");
const quote = page("quote"),
  fold = page("foldaway");
const extract = (s, a, b) => {
  const start = s.indexOf(a),
    end = s.indexOf(b, start);
  if (start < 0 || end < 0) throw Error(a);
  return s.slice(start, end);
};
write(
  "dist/engines.mjs",
  "export " +
    extract(quote, "function price(", "function pdf(").replace(
      "return {cost,target,",
      "return {cost,target,labour,supply,",
    ) +
    "\nexport " +
    extract(fold, "const fields=", "const el=id").replaceAll(
      "function ",
      "function ",
    ) +
    "\nexport {build,cost,fsParse,cutCSV,estimateFrom,defaults,worktop,nest,cutlist,importBuild,importDefaults,importCost,layouts,bays,estimateDefaults,fromImport,linePrice,estimateCost,TIMBER,timberPack,supplierOrder}",
);
write(
  "dist/calculator.js",
  read("dist/engines.mjs", "utf8") +
    "\nexport " +
    extract(fold, "function draft(", "el('csv').onclick"),
);
for (const name of ["index"]) {
  let html = page(name).replaceAll(
    "localStorage",
    "({getItem:()=>null,setItem:()=>{},removeItem:()=>{}})",
  );
  const code = read("private/" + name + ".js", "utf8");
  const marker = name === "index" ? "})();\n</script>" : "</script>";
  html = html.replaceAll("\r\n", "\n");
  const at = html.lastIndexOf(marker);
  if (at < 0) throw Error(name);
  html = html.slice(0, at) + "\n" + code + "\n" + html.slice(at);
  write(
    "dist/" + (name === "index" ? "cabinet" : name) + ".html",
    html.replace(
      "Provisional 1,150 mm height chosen for sheet fit.",
      "Check sheet fit and installation height against the brief.",
    ),
  );
}
for (const file of [
  "home.html",
  "app.js",
  "style.css",
  "flow.css",
  "flow.js",
  "geometry.js",
  "call.js",
  "call.css",
  "rules.js",
  "view3d.js",
])
  write("dist/" + file, read("private/" + file));

// three.js, vendored unchanged except that OrbitControls imports the local
// module instead of the bare 'three' specifier (no import map needed).
mkdirSync("dist/vendor", { recursive: true });
for (const file of ["three.core.js", "three.module.js"])
  write("dist/vendor/" + file, read("private/vendor/" + file));
const orbit = read("private/vendor/OrbitControls.js", "utf8");
if (!orbit.includes("} from 'three';")) throw Error("OrbitControls import changed");
write("dist/vendor/OrbitControls.js", orbit.replace("} from 'three';", "} from './three.module.js';"));