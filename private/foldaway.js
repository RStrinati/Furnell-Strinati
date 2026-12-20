window.studioLoad = (x) => {
  rates = fsParse(x.csv);
  el("ref").value = x.id;
  el("ref").readOnly = true;
  const p = x.design?.p || x.initial;
  for (const [k] of fields) el(k).value = p[k] ?? 0;
  el("mode").value = "stock";
  draw();
};
window.studioSave = () => {
  draw();
  if (!current) throw Error(el("error").textContent);
  return current.p;
};
