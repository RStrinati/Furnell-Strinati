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
    "\nexport {build,cost,fsParse,cutCSV,estimateFrom,defaults,worktop,nest,cutlist,importBuild,importDefaults,importCost,layouts,bays,estimateDefaults,fromImport,linePrice,estimateCost,TIMBER,timberPack,supplierOrder,STARTERS,applyTemplate,DESIGN_SECTION,fromDesign,readBundle,rateStatus,hardware,addonHours,ADDON_HOURS,ADDONS}",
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
  "model3d.js",
])
  write("dist/" + file, read("private/" + file));

// The SketchUp extension as an .rbz (a zip, stored without compression).
{
  const files = ["fs_studio_export.rb", "fs_studio_export/main.rb"].map((name) => [name, read("sketchup/" + name)]);
  const crc = (b) => {
    let c = ~0;
    for (const x of b) {
      c ^= x;
      for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
    return ~c >>> 0;
  };
  const local = [],
    central = [];
  let at = 0;
  for (const [name, body] of files) {
    const n = Buffer.from(name),
      h = Buffer.alloc(30),
      c = Buffer.alloc(46),
      sum = crc(body);
    h.writeUInt32LE(0x04034b50, 0);
    h.writeUInt16LE(20, 4);
    h.writeUInt32LE(0x00210000, 10); // 1980-01-01 00:00, so builds are identical
    h.writeUInt32LE(sum, 14);
    h.writeUInt32LE(body.length, 18);
    h.writeUInt32LE(body.length, 22);
    h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(20, 4);
    c.writeUInt16LE(20, 6);
    c.writeUInt32LE(0x00210000, 12);
    c.writeUInt32LE(sum, 16);
    c.writeUInt32LE(body.length, 20);
    c.writeUInt32LE(body.length, 24);
    c.writeUInt16LE(n.length, 28);
    c.writeUInt32LE(at, 42);
    local.push(h, n, body);
    central.push(c, n);
    at += 30 + n.length + body.length;
  }
  const dir = Buffer.concat(central),
    end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(at, 16);
  write("dist/fs_studio_export.rbz", Buffer.concat([...local, dir, end]));
}
// three.js, vendored unchanged except that OrbitControls imports the local
// module instead of the bare 'three' specifier (no import map needed).
mkdirSync("dist/vendor", { recursive: true });
for (const file of ["three.core.js", "three.module.js"])
  write("dist/vendor/" + file, read("private/vendor/" + file));
const orbit = read("private/vendor/OrbitControls.js", "utf8");
if (!orbit.includes("} from 'three';")) throw Error("OrbitControls import changed");
write("dist/vendor/OrbitControls.js", orbit.replace("} from 'three';", "} from './three.module.js';"));