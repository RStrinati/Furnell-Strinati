window.studioLoad = (x) => {
  const b = x.brief;
  f.product.value = x.quick.p.product;
  defaults();
  rates = { ...x.rates, approved: 0 };
  for (const [k, v] of Object.entries({
    ...x.quick.p,
    ref: x.id,
    client: x.client,
    email: x.email,
    suburb: x.address,
    height: b.height,
    depth: b.depth,
    scope: [
      b.material,
      b.finish,
      b.storage,
      b.hardware,
      b.led ? "Integrated LED" : "",
      b.install,
      b.desktop ? "Desktop " + b.desktop + " mm" : "",
    ]
      .filter(Boolean)
      .join(" / "),
  })) {
    if (f[k]) {
      f[k].value = v;
      f[k].readOnly = true;
    }
  }
  for (const el of document.querySelectorAll(
    "section:first-child > label,section:first-child > button,section:first-child > small,aside label,aside small,aside nav,form section:last-child",
  ))
    el.hidden = true;
  f.pack.value = "";
  f.founder.value = x.events?.[0]?.founder || "To confirm";
  $("rates").disabled = true;
  f.product.addEventListener("change", () => window.studioLoad(x));
  render();
  $("note").textContent =
    "Preliminary only · Internal cost AUD " +
    x.quick.cost.toFixed(2) +
    " · Target AUD " +
    x.quick.target.toFixed(2) +
    " · Change dimensions in the project brief.";
};
