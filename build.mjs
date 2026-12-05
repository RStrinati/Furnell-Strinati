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
    "\nexport {build,cost,fsParse,cutCSV,estimateFrom,defaults,worktop}",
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
])
  write("dist/" + file, read("private/" + file));
