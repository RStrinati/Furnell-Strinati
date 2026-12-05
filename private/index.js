window.studioLoad = (x) => {
  for (const item of document.querySelectorAll(
    ".fsbar,.project-toolbar-actions,#fsFile,#fsClear,#fsCopy,#fsRow",
  ))
    item.hidden = true;
  fsEl("Job").closest("label").hidden = true;
  document.querySelector("#fsCost > p").textContent =
    "Supplier rates are loaded from the project. Map each material to its stock below.";
  const b = x.brief,
    n = Math.ceil(b.width / 600);
  const state = deepCopy(defaults);
  state.cabDepth = b.depth / 25.4;
  state.cabHeight = b.height / 25.4 - state.kickHeight;
  state.cabinets = Array.from({ length: n }, (_, i) => ({
    ...defaults.cabinets[0],
    uid: "bay-" + i,
    label: "Bay " + (i + 1),
    width: b.width / n / 25.4,
    type: i < b.drawers ? "drawer" : "door",
    stackSpec: i < b.drawers ? "1" : "",
    shelves:
      i < b.drawers
        ? 0
        : Math.floor(b.shelves / n) + (i < b.shelves % n ? 1 : 0),
  }));
  fsEl("Job").value = x.id;
  fsEl("Job").readOnly = true;
  fsRates = fsParse(x.csv);
  fsEl("Pane").hidden = false;
  applyState(x.design?.state || state);
  fsChoices = { ...(x.design?.choices || {}) };
  if (!x.design?.choices && /plywood/i.test(b.material))
    for (const summary of window.__cabinetDrafterPacked?.summaries || []) {
      const part = window.__cabinetDrafterPacked.packed.instances.find(
        (v) => v.material === summary.material,
      );
      const code =
        "PLY" + String(Math.round(part.thickness * 25.4)).padStart(2, "0");
      if (fsRates.has(code)) fsChoices[summary.material] = code;
    }
  fsOverrides = x.design?.overrides || {};
  fsRender();
};
window.studioSave = () => ({
  state: currentCanonicalState(),
  choices: fsChoices,
  overrides: fsOverrides,
  lines: fsList,
  counts: fsCounts,
});
