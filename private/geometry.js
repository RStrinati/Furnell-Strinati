/* FS Studio geometry contract v1. Millimetres; concept only. */
(function (root) {
  "use strict";
  function model(p, parts) {
    const L = p.left,
      C = p.centre,
      R = p.right,
      H = p.height,
      D = p.depth,
      W = p.wing,
      F = p.leaf;
    const components = [],
      used = new Set();
    function take(name, origin, size, role = "fixed") {
      const part = parts.find((v) => v.name === name && !used.has(v.id));
      if (!part) throw Error("Missing component: " + name);
      const sorted = (a) => a.slice().sort((a, b) => a - b);
      if (
        sorted(size).some(
          (v, i) => Math.abs(v - sorted([part.a, part.d, part.t])[i]) > 1e-6,
        )
      )
        throw Error("Geometry/cut list mismatch: " + part.id);
      used.add(part.id);
      components.push({
        id: part.id,
        name,
        origin,
        size,
        role,
        material: { family: "plywood", thickness: part.t },
        blank: { a: part.a, b: part.d, grain: "A" },
        operations: [],
      });
    }
    for (const [name, x, w, d] of [
      ["Left", 0, L, W],
      ["Centre", L, C, D],
      ["Right", L + C, R, W],
    ]) {
      take(name + " back", [x, 0, 0], [w, 12, H]);
      take(name + " side", [x, 12, 0], [18, d, H]);
      take(name + " side", [x + w - 18, 12, 0], [18, d, H]);
      take(name + " top / bottom", [x + 18, 12, 0], [w - 36, d, 18]);
      take(name + " top / bottom", [x + 18, 12, H - 18], [w - 36, d, 18]);
    }
    for (let i = 0; i < p.shelves; i++)
      take(
        "Left shelf",
        [18, 12, ((i + 1) * H) / (p.shelves + 1) - 9],
        [L - 36, W, 18],
      );
    take("Worktop flap", [L + 21, 12 + D, 18], [C - 42, F, 18], "flap");
    take("Monitor header shelf", [L + 18, 12, H - 90], [C - 36, D, 18]);
    const x = L + C + 18,
      w = R - 36,
      A = p.drawer,
      N = p.drawers,
      T = p.trays,
      G = p.clearance,
      run = W - 30,
      inside = w - 2 * G;
    take("Printer platform", [x, 12, 18 + N * A + 18], [w, W, 18]);
    take("Tray base", [x, 12, H - 18 - 72 * (T + 1)], [w, W, 18]);
    for (let i = 0; i < T; i++)
      take("Paper divider", [x, 12, H - 18 - 72 * (i + 1)], [w, W - 20, 12]);
    for (let i = 0; i < N; i++) {
      const z = 18 + i * A;
      take("Drawer face", [x + 3, 12 + W, z + 1.5], [w - 6, 18, A - 3]);
      take("Drawer side", [x + G, 12 + 15, z + 6], [12, run, A - 30]);
      take(
        "Drawer side",
        [x + G + inside - 12, 12 + 15, z + 6],
        [12, run, A - 30],
      );
      take(
        "Drawer box end",
        [x + G + 12, 27, z + 6],
        [inside - 24, 12, A - 30],
      );
      take(
        "Drawer box end",
        [x + G + 12, 27 + run - 12, z + 6],
        [inside - 24, 12, A - 30],
      );
      take("Drawer bottom", [x + G, 27, z], [inside, run, 6]);
    }
    if (used.size !== parts.length) throw Error("Unmapped cut list components");
    // Wall-mounted: the flap hinges on the centre bottom panel, so the open
    // worktop surface (bottom panel + flap, 36 mm) sits at desktop height.
    const Z = mountHeight(p);
    for (const c of components) c.origin[2] += Z;
    return {
      schema: "fs.product.geometry.v2",
      product: "FS02",
      unit: "mm",
      status: "CONCEPT_RFQ_ONLY",
      axes: "x width, y depth from wall, z height above finished floor",
      mount: Z,
      components,
      parameters: { ...p },
    };
  }
  function mountHeight(p) {
    return Number.isFinite(p.desktop) && p.desktop > 36 ? p.desktop - 36 : 0;
  }
  function pose(c, closed) {
    if (c.role !== "flap" || !closed) return c;
    const [x, y, z] = c.origin,
      [w, d, t] = c.size;
    return { ...c, origin: [x, y, z], size: [w, t, d] };
  }
  function svg(m, closed) {
    const faces = [],
      project = ([x, y, z]) => [x + y * 0.55, -z + y * 0.3];
    const colors = ["#b39773", "#e5c9a2", "#c6a47e"];
    for (const c0 of m.components) {
      const c = pose(c0, closed),
        [x, y, z] = c.origin,
        [w, d, h] = c.size;
      const pts = [
        [x, y, z],
        [x + w, y, z],
        [x + w, y + d, z],
        [x, y + d, z],
        [x, y, z + h],
        [x + w, y, z + h],
        [x + w, y + d, z + h],
        [x, y + d, z + h],
      ];
      for (const [i, ids] of [
        [0, [1, 2, 6, 5]],
        [1, [4, 5, 6, 7]],
        [2, [3, 2, 6, 7]],
      ]) {
        const pp = ids.map((j) => project(pts[j]));
        faces.push({
          pp,
          depth:
            ids.reduce(
              (n, j) => n + pts[j][1] + pts[j][0] * 0.12 - pts[j][2] * 0.01,
              0,
            ) / 4,
          color: colors[i],
        });
      }
    }
    const span = (m.parameters.left || 0) + (m.parameters.centre || 0) + (m.parameters.right || 0),
      floor = [project([-150, 0, 0]), project([span + 150, 0, 0])];
    const all = faces
        .flatMap((f) => f.pp)
        .concat(floor, [[floor[0][0], floor[0][1] + 90]]),
      xs = all.map((p) => p[0]),
      ys = all.map((p) => p[1]),
      minX = Math.min(...xs) - 35,
      minY = Math.min(...ys) - 35,
      maxX = Math.max(...xs) + 35,
      maxY = Math.max(...ys) + 35;
    return (
      '<svg role="img" aria-label="Concept assembly preview" viewBox="' +
      [minX, minY, maxX - minX, maxY - minY].join(" ") +
      '">' +
      '<line x1="' +
      floor[0][0] +
      '" y1="' +
      floor[0][1] +
      '" x2="' +
      floor[1][0] +
      '" y2="' +
      floor[1][1] +
      '" stroke="#8a8f86" stroke-width="3" stroke-dasharray="18 12"/>' +
      '<text x="' +
      floor[0][0] +
      '" y="' +
      (floor[0][1] + 70) +
      '" font-size="56" fill="#6b7068">Floor · worktop ' +
      (m.mount ? m.mount + 36 + " mm" : "height not set") +
      "</text>" +
      faces
        .sort((a, b) => a.depth - b.depth)
        .map(
          (f) =>
            '<polygon points="' +
            f.pp.map((p) => p.join(",")).join(" ") +
            '" fill="' +
            f.color +
            '" stroke="#594b3c" stroke-width="2"/>',
        )
        .join("") +
      "</svg>"
    );
  }
  function dxf(m) {
    // Individual rectangular blank outlines, spaced apart. Not assembly or nested toolpaths.
    const out = [
      "0",
      "SECTION",
      "2",
      "HEADER",
      "9",
      "$INSUNITS",
      "70",
      "4",
      "0",
      "ENDSEC",
      "0",
      "SECTION",
      "2",
      "ENTITIES",
    ];
    let x = 0;
    for (const c of m.components) {
      const a = c.blank.a,
        b = c.blank.b,
        layer = "RFQ_ONLY_" + c.material.thickness + "MM";
      for (const [u, v, s, t] of [
        [x, 0, x + a, 0],
        [x + a, 0, x + a, b],
        [x + a, b, x, b],
        [x, b, x, 0],
      ])
        out.push(
          "0",
          "LINE",
          "8",
          layer,
          "10",
          String(u),
          "20",
          String(v),
          "30",
          "0",
          "11",
          String(s),
          "21",
          String(t),
          "31",
          "0",
        );
      out.push(
        "0",
        "TEXT",
        "8",
        "RFQ_ONLY_LABELS",
        "10",
        String(x),
        "20",
        String(b + 10),
        "30",
        "0",
        "40",
        "15",
        "1",
        c.id + " DO NOT CUT",
      );
      x += a + 60;
    }
    return out.concat(["0", "ENDSEC", "0", "EOF", ""]).join("\r\n");
  }
  // Nested sheets for the CNC router: one sheet outline per stock sheet,
  // laid left to right, with each blank at its planned position.
  // Layers: SHEET_<t>MM, CUT_OUTSIDE_<t>MM, LABEL. Y is flipped so the
  // drawing matches the on-screen sheet maps (origin upper left).
  function nest(layout, p, released) {
    const out = ["0", "SECTION", "2", "HEADER", "9", "$INSUNITS", "70", "4", "0", "ENDSEC", "0", "SECTION", "2", "ENTITIES"];
    const L = p.sheetL,
      W = p.sheetW;
    const rect = (layer, x, y, a, b) => {
      for (const [u, v, s, t] of [
        [x, y, x + a, y],
        [x + a, y, x + a, y + b],
        [x + a, y + b, x, y + b],
        [x, y + b, x, y],
      ])
        out.push("0", "LINE", "8", layer, "10", String(u), "20", String(v), "30", "0", "11", String(s), "21", String(t), "31", "0");
    };
    const text = (x, y, h, value) =>
      out.push("0", "TEXT", "8", "LABEL", "10", String(x), "20", String(y), "30", "0", "40", String(h), "1", value);
    layout.sheets.forEach((sh, i) => {
      const ox = i * (L + 300);
      rect("SHEET_" + sh.t + "MM", ox, 0, L, W);
      text(ox, W + 40, 40, "SHEET " + sh.id + " / " + sh.t + " MM / GRAIN ALONG X" + (released ? "" : " / RFQ ONLY - DO NOT CUT"));
      for (const v of sh.items) {
        const y = W - v.y - v.d;
        rect("CUT_OUTSIDE_" + sh.t + "MM", ox + v.x, y, v.a, v.d);
        text(ox + v.x + 10, y + v.d / 2, Math.max(8, Math.min(40, v.d / 3)), v.id);
      }
    });
    return out.concat(["0", "ENDSEC", "0", "EOF", ""]).join("\r\n");
  }
  // Assembly and installation sequence derived from the same components
  // the cut list produces, so instructions always match the parts.
  function guide(m) {
    const p = m.parameters,
      Z = m.mount,
      ids = (name) => m.components.filter((c) => c.name === name).map((c) => c.id),
      above = (name) =>
        m.components
          .filter((c) => c.name === name)
          .map((c) => Math.round(c.origin[2] - Z + c.size[2]))
          .sort((a, b) => a - b),
      steps = [];
    const step = (title, parts, detail) => steps.push({ title, parts: parts.flat(), detail });
    step("Check the parts", m.components.map((c) => c.id), [
      m.components.length + " labelled panels. Tick each ID against the part schedule before leaving the CNC workshop.",
      "Check thickness, grain direction (A along grain) and edge damage. Set aside anything chipped.",
    ]);
    for (const [bay, width, depth] of [
      ["Left", p.left, p.wing],
      ["Centre", p.centre, p.depth],
      ["Right", p.right, p.wing],
    ])
      step(bay + " box", [ids(bay + " side"), ids(bay + " top / bottom"), ids(bay + " back")], [
        "Outside size " + width + " W × " + p.height + " H × " + (depth + 12) + " D mm including the 12 mm back.",
        "Fix top and bottom between the sides, then fit the back. Check the diagonals match before the glue sets.",
      ]);
    if (p.shelves)
      step("Left shelves", [ids("Left shelf")], [
        "Shelf tops at " + above("Left shelf").join(", ") + " mm above the box underside.",
      ]);
    step("Printer bay fit-out", [ids("Printer platform"), ids("Tray base"), ids("Paper divider")], [
      "Printer platform top at " + above("Printer platform")[0] + " mm, tray base top at " + above("Tray base")[0] + " mm above the box underside.",
      p.trays ? "Paper dividers at " + above("Paper divider").join(", ") + " mm." : "No paper dividers.",
    ]);
    if (p.drawers)
      step("Drawers", [ids("Drawer side"), ids("Drawer box end"), ids("Drawer bottom"), ids("Drawer face")], [
        p.drawers + " drawers at " + p.drawer + " mm pitch. Allow " + p.clearance + " mm per side for runners.",
        "Assemble the boxes square, fit the runners, then fit the faces with a 3 mm gap between them.",
      ]);
    step("Monitor header shelf", [ids("Monitor header shelf")], [
      "Fit inside the centre box, top at " + above("Monitor header shelf")[0] + " mm above the box underside.",
    ]);
    step("Mark the wall", [], [
      "Underside of all boxes at " + Z + " mm above the finished floor. Top of the boxes at " + (Z + p.height) + " mm.",
      "Overall width " + (p.left + p.centre + p.right) + " mm: left box " + p.left + ", centre " + p.centre + ", right " + p.right + ".",
      "Find the studs or check the masonry, and confirm a fixing that suits the wall before drilling. Check for services.",
    ]);
    step("Hang the boxes", [], [
      "Hang the centre box first, level both ways, then the left and right boxes, tight to it.",
      "Screw adjacent sides together and fix through the backs at the marked fixing points.",
    ]);
    step("Worktop flap", [ids("Worktop flap")], [
      "Hinge the flap on the front edge of the centre box bottom. Open, the worktop surface must read " + (Z + 36) + " mm above the floor.",
      "Fit the stays or supports and load-test the open flap before handover. Check it clears the side boxes as it closes.",
    ]);
    if (p.led)
      step("Lighting and cables", [], [
        "Fit the LED strip and driver, run cables to the outlet, and check that the flap closes without pinching them.",
      ]);
    step("Final checks and handover", [], [
      "Flap level and stays secure; drawers run smoothly; all fixings tight; labels removed; surfaces cleaned.",
      "Take photos, and show the client how to open, close and look after the unit.",
    ]);
    return steps;
  }
  root.FSGeometry = Object.freeze({ model, pose, svg, dxf, nest, guide, mountHeight });
})(globalThis);
