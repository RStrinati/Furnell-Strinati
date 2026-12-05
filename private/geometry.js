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
        ...(part.shape ? { shape: part.shape } : {}),
      });
    }
    // Wall-mounted. The flap hinges on the centre bottom panel, so the centre
    // underside sits 36 mm (bottom panel + flap) below the worktop. The side
    // bays hang 'drop' below the centre box. Older designs without centreH /
    // drop keep three equal boxes on one line.
    const ZC = mountHeight(p),
      ZS = ZC - (p.drop || 0),
      HC = p.centreH ?? H;
    let base = 0;
    const put = (name, [x, y, z], size, role) => {
      take(name, [x, y, z + base], size, role);
      components.at(-1).base = base;
    };
    // A side bay left out of the layout has width 0 and no parts.
    for (const [name, x, w, d, h, z0] of [
      ["Left", 0, L, W, H, ZS],
      ["Centre", L, C, D, HC, ZC],
      ["Right", L + C, R, W, H, ZS],
    ]) {
      if (!w) continue;
      base = z0;
      put(name + " back", [x, 0, 0], [w, 12, h]);
      put(name + " side", [x, 12, 0], [18, d, h]);
      put(name + " side", [x + w - 18, 12, 0], [18, d, h]);
      put(name + " top / bottom", [x + 18, 12, 0], [w - 36, d, 18]);
      put(name + " top / bottom", [x + 18, 12, h - 18], [w - 36, d, 18]);
    }
    base = ZS;
    for (let i = 0; L && i < p.shelves; i++)
      put(
        "Left shelf",
        [18, 12, ((i + 1) * H) / (p.shelves + 1) - 9],
        [L - 36, W, 18],
      );
    base = ZC;
    put("Worktop flap", [L + 21, 12 + D, 18], [C - 42, F, 18], "flap");
    put("Monitor header shelf", [L + 18, 12, HC - 90], [C - 36, D, 18]);
    base = ZS;
    const x = L + C + 18,
      w = R - 36,
      A = p.drawer,
      N = p.drawers,
      T = p.trays,
      G = p.clearance,
      run = W - 30,
      inside = w - 2 * G;
    if (R) {
      put("Printer platform", [x, 12, 18 + N * A + 18], [w, W, 18]);
      put("Tray base", [x, 12, H - 18 - 72 * (T + 1)], [w, W, 18]);
    }
    for (let i = 0; R && i < T; i++)
      put("Paper divider", [x, 12, H - 18 - 72 * (i + 1)], [w, W - 20, 12]);
    for (let i = 0; R && i < N; i++) {
      const z = 18 + i * A;
      put("Drawer face", [x + 3, 12 + W, z + 1.5], [w - 6, 18, A - 3]);
      put("Drawer side", [x + G, 12 + 15, z + 6], [12, run, A - 30]);
      put("Drawer side", [x + G + inside - 12, 12 + 15, z + 6], [12, run, A - 30]);
      put("Drawer box end", [x + G + 12, 27, z + 6], [inside - 24, 12, A - 30]);
      put("Drawer box end", [x + G + 12, 27 + run - 12, z + 6], [inside - 24, 12, A - 30]);
      put("Drawer bottom", [x + G, 27, z], [inside, run, 6]);
    }
    if (used.size !== parts.length) throw Error("Unmapped cut list components");
    return {
      schema: "fs.product.geometry.v3",
      product: "FS02",
      unit: "mm",
      status: "CONCEPT_RFQ_ONLY",
      axes: "x width, y depth from wall, z height above finished floor",
      mount: ZC,
      sides: ZS,
      centreHeight: HC,
      components,
      parameters: { ...p },
    };
  }
  // Shaped panel outline (from the engine's worktop()) as points, arcs sampled.
  function trace(s, steps = 8) {
    const pts = [];
    for (const g of s.segs)
      if (g.t === "line") pts.push(g.a);
      else
        for (let i = 0; i < steps; i++) {
          const t = ((g.from + ((g.to - g.from) * i) / steps) * Math.PI) / 180;
          pts.push([g.c[0] + g.r * Math.cos(t), g.c[1] + g.r * Math.sin(t)]);
        }
    return pts;
  }
  const ring = (h, n = 20) =>
    Array.from({ length: n }, (_, i) => [
      h.c[0] + h.r * Math.cos((2 * Math.PI * i) / n),
      h.c[1] + h.r * Math.sin((2 * Math.PI * i) / n),
    ]);
  const num = (v) => String(Math.round(v * 1000) / 1000);
  // DXF entities for a shaped panel placed at (ox, oy): outline as LINE/ARC,
  // holes as CIRCLE on the inside-cut layer.
  function shapeDxf(out, s, ox, oy, outside, inside) {
    for (const g of s.segs)
      if (g.t === "line")
        out.push("0", "LINE", "8", outside, "10", num(ox + g.a[0]), "20", num(oy + g.a[1]), "30", "0", "11", num(ox + g.b[0]), "21", num(oy + g.b[1]), "31", "0");
      else
        out.push("0", "ARC", "8", outside, "10", num(ox + g.c[0]), "20", num(oy + g.c[1]), "30", "0", "40", num(g.r), "50", num(g.from), "51", num(g.to));
    for (const h of s.holes)
      out.push("0", "CIRCLE", "8", inside, "10", num(ox + h.c[0]), "20", num(oy + h.c[1]), "30", "0", "40", num(h.r));
  }
  // Top view of the worktop, front edge at the bottom, with its main sizes.
  function plan(s) {
    const pad = 60,
      w = s.a,
      d = s.d,
      poly = (pts, attrs) =>
        '<polygon points="' + pts.map((p) => num(p[0]) + "," + num(p[1])).join(" ") + '" ' + attrs + "/>";
    return (
      '<svg role="img" aria-label="Worktop plan" viewBox="' + [-pad, -pad, w + 2 * pad, d + 2 * pad + 40].join(" ") + '">' +
      poly(trace(s, 12), 'fill="#e5c9a2" stroke="#594b3c" stroke-width="3"') +
      s.holes.map((h) => poly(ring(h, 28), 'fill="#3a332b"')).join("") +
      '<text x="' + w / 2 + '" y="-18" font-size="34" text-anchor="middle" fill="#6b7068">Hinge edge · ' + num(w) + " mm</text>" +
      '<text x="' + w / 2 + '" y="' + (d + 50) + '" font-size="34" text-anchor="middle" fill="#6b7068">Front edge · depth ' + num(d) + " mm</text>" +
      "</svg>"
    );
  }
  // Drag handles for the 3D view: where each sits (model mm), the axis it
  // moves along (0 x, 1 y, 2 z) and which design value it changes:
  // value + sign * movement. The host checks the result with build().
  function handles(m, closed) {
    const p = m.parameters,
      L = p.left,
      C = p.centre,
      W = p.wing,
      D = p.depth,
      ZC = m.mount,
      ZS = m.sides ?? ZC,
      HC = m.centreHeight ?? p.height;
    const R = p.right,
      list = [{ key: "centreH", label: "Centre box height", at: [L + C / 2, 12 + D, ZC + HC], axis: 2, sign: 1 }];
    // Bay handles only for the side bays in the layout.
    if (L) list.push({ key: "left", label: "Left bay", at: [L, 12 + W, ZS + p.height], axis: 0, sign: 1 });
    if (R) list.push({ key: "right", label: "Printer bay", at: [L + C, 12 + W, ZS + p.height], axis: 0, sign: -1 });
    if (L || R)
      list.push({ key: "drop", label: "Side bays below centre", at: [L ? L / 2 : L + C + R / 2, 12 + W, ZS], axis: 2, sign: -1 });
    if (!closed)
      list.push({ key: "leaf", label: "Worktop depth", at: [L + C / 2, 12 + D + p.leaf, ZC + 36], axis: 1, sign: 1 });
    return list.map((h) => ({ ...h, value: p[h.key] }));
  }
  // New value for a handle moved by `delta` mm, snapped to `step` mm.
  const dragValue = (h, delta, step = 10) =>
    Math.round((h.value + h.sign * delta) / step) * step;
  function mountHeight(p) {
    return Number.isFinite(p.desktop) && p.desktop > 36 ? p.desktop - 36 : 0;
  }
  function pose(c, closed) {
    if (c.role !== "flap" || !closed) return c;
    const [x, y, z] = c.origin,
      [w, d, t] = c.size;
    return { ...c, origin: [x, y, z], size: [w, t, d] };
  }
  // Draw order for axis-aligned parts seen from +x, +y, +z: a part is in front
  // of another if it lies wholly beyond it along some axis. Parts that do not
  // overlap on screen need no order. Kahn's sort, nearest-last.
  function order(items, overlaps) {
    const n = items.length,
      next = items.map(() => []),
      indeg = new Array(n).fill(0),
      eps = 1e-6;
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        if (!overlaps(items[i], items[j])) continue;
        const a = items[i],
          b = items[j];
        // Separated along an axis: the part on the + side is nearer. If two
        // axes disagree, no sight line meets both parts, so no order is needed.
        let aFront = false,
          bFront = false;
        for (let k = 0; k < 3; k++) {
          if (a.min[k] - b.max[k] > -eps) aFront = true;
          if (b.min[k] - a.max[k] > -eps) bFront = true;
        }
        if (aFront === bFront) continue;
        const first = aFront ? j : i;
        const later = first === i ? j : i;
        next[first].push(later);
        indeg[later]++;
      }
    const key = (v) => v.min[0] + v.min[1] + v.min[2],
      ready = items.map((_, i) => i).filter((i) => !indeg[i]),
      out = [];
    while (ready.length) {
      ready.sort((a, b) => key(items[b]) - key(items[a]));
      const i = ready.pop();
      out.push(items[i]);
      for (const j of next[i]) if (!--indeg[j]) ready.push(j);
    }
    if (out.length < n)
      out.push(...items.filter((v) => !out.includes(v)).sort((a, b) => key(a) - key(b)));
    return out;
  }
  function svg(m, closed) {
    const boxes = [],
      // Depth recedes up and to the right, so the right, front and top faces
      // of each part face the viewer.
      project = ([x, y, z]) => [x - y * 0.55, -z + y * 0.3];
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
      let faces = [
        [0, [1, 2, 6, 5]],
        [1, [4, 5, 6, 7]],
        [2, [3, 2, 6, 7]],
      ].map(([i, ids]) => ({ pp: ids.map((j) => project(pts[j])), color: colors[i] }));
      if (c.shape) {
        // Shaped worktop: back surface (shows the thickness), then the
        // face the viewer sees, then the grommet holes on it.
        const up = c.size[2] !== c0.size[2],
          at = (u, v, near) =>
            project(up ? [x + u, y + (near ? d : 0), z + v] : [x + u, y + v, z + (near ? h : 0)]),
          face = (pts, near) => pts.map(([u, v]) => at(u, v, near)),
          outline = trace(c.shape);
        faces = [
          { pp: face(outline, false), color: colors[0] },
          { pp: face(outline, true), color: colors[up ? 2 : 1] },
          ...c.shape.holes.map((hole) => ({ pp: face(ring(hole), true), color: "#3a332b" })),
        ];
      }
      const flat = faces.flatMap((f) => f.pp);
      boxes.push({
        min: [x, y, z],
        max: [x + w, y + d, z + h],
        faces,
        lo: [Math.min(...flat.map((q) => q[0])), Math.min(...flat.map((q) => q[1]))],
        hi: [Math.max(...flat.map((q) => q[0])), Math.max(...flat.map((q) => q[1]))],
      });
    }
    const faces = order(
      boxes,
      (a, b) => a.lo[0] < b.hi[0] - 0.5 && b.lo[0] < a.hi[0] - 0.5 && a.lo[1] < b.hi[1] - 0.5 && b.lo[1] < a.hi[1] - 0.5,
    ).flatMap((b) => b.faces);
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
      if (c.shape) shapeDxf(out, c.shape, x, 0, layer, layer + "_INSIDE");
      else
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
  // Layers: SHEET_<t>MM, CUT_OUTSIDE_<t>MM, CUT_INSIDE_<t>MM (holes, cut
  // first), LABEL. Y is flipped so the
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
        if (v.shape)
          shapeDxf(out, v.shape, ox + v.x, y, "CUT_OUTSIDE_" + sh.t + "MM", "CUT_INSIDE_" + sh.t + "MM");
        else rect("CUT_OUTSIDE_" + sh.t + "MM", ox + v.x, y, v.a, v.d);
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
      S = m.sides ?? Z,
      HC = m.centreHeight ?? p.height,
      ids = (name) => m.components.filter((c) => c.name === name).map((c) => c.id),
      above = (name) =>
        m.components
          .filter((c) => c.name === name)
          .map((c) => Math.round(c.origin[2] - (c.base ?? Z) + c.size[2]))
          .sort((a, b) => a - b),
      steps = [];
    const step = (title, parts, detail) => steps.push({ title, parts: parts.flat(), detail });
    step("Check the parts", m.components.map((c) => c.id), [
      m.components.length + " labelled panels. Tick each ID against the part schedule before leaving the CNC workshop.",
      "Check thickness, grain direction (A along grain) and edge damage. Set aside anything chipped.",
    ]);
    for (const [bay, width, depth, h] of [
      ["Left", p.left, p.wing, p.height],
      ["Centre", p.centre, p.depth, HC],
      ["Right", p.right, p.wing, p.height],
    ])
      if (width)
        step(bay + " box", [ids(bay + " side"), ids(bay + " top / bottom"), ids(bay + " back")], [
          "Outside size " + width + " W × " + h + " H × " + (depth + 12) + " D mm including the 12 mm back.",
          "Fix top and bottom between the sides, then fit the back. Check the diagonals match before the glue sets.",
        ]);
    if (p.left && p.shelves)
      step("Left shelves", [ids("Left shelf")], [
        "Shelf tops at " + above("Left shelf").join(", ") + " mm above the box underside.",
      ]);
    if (p.right)
      step("Printer bay fit-out", [ids("Printer platform"), ids("Tray base"), ids("Paper divider")], [
        "Printer platform top at " + above("Printer platform")[0] + " mm, tray base top at " + above("Tray base")[0] + " mm above the box underside.",
        p.trays ? "Paper dividers at " + above("Paper divider").join(", ") + " mm." : "No paper dividers.",
      ]);
    if (p.right && p.drawers)
      step("Drawers", [ids("Drawer side"), ids("Drawer box end"), ids("Drawer bottom"), ids("Drawer face")], [
        p.drawers + " drawers at " + p.drawer + " mm pitch. Allow " + p.clearance + " mm per side for runners.",
        "Assemble the boxes square, fit the runners, then fit the faces with a 3 mm gap between them.",
      ]);
    step("Monitor header shelf", [ids("Monitor header shelf")], [
      "Fit inside the centre box, top at " + above("Monitor header shelf")[0] + " mm above the box underside.",
    ]);
    const sides = [p.left && "left", p.right && "right"].filter(Boolean),
      boxes = sides.length === 2 ? "Left and right boxes" : sides.length ? sides[0][0].toUpperCase() + sides[0].slice(1) + " box" : "";
    step("Mark the wall", [], [
      "Centre box: underside " + Z + " mm, top " + (Z + HC) + " mm above the finished floor.",
      ...(boxes ? [boxes + ": underside " + S + " mm, top " + (S + p.height) + " mm above the finished floor."] : []),
      sides.length
        ? "Overall width " + (p.left + p.centre + p.right) + " mm: " +
          [p.left && "left box " + p.left, "centre " + p.centre, p.right && "right " + p.right].filter(Boolean).join(", ") + "."
        : "Overall width " + p.centre + " mm (desk only).",
      "Find the studs or check the masonry, and confirm a fixing that suits the wall before drilling. Check for services.",
    ]);
    step(sides.length ? "Hang the boxes" : "Hang the box", [], [
      sides.length
        ? "Hang the centre box first, level both ways, then the " + sides.join(" and ") + " box" + (sides.length > 1 ? "es" : "") + " tight to it at " + (sides.length > 1 ? "their" : "its") + " own marked height."
        : "Hang the centre box level both ways.",
      sides.length
        ? "Screw adjacent sides together and fix through the backs at the marked fixing points."
        : "Fix through the back at the marked fixing points.",
    ]);
    const flap = m.components.find((c) => c.name === "Worktop flap");
    step("Worktop flap", [ids("Worktop flap")], [
      "Hinge the flap on the front edge of the centre box bottom. Open, the worktop surface must read " + (Z + 36) + " mm above the floor.",
      ...(flap?.shape
        ? [
            "Shaped worktop: " + flap.shape.note + ". The hinge edge is the edge with the notch and grommets; rounded corners go to the front.",
            ...(flap.shape.holes.length ? ["Fit " + flap.shape.holes.length + " cable grommet cap" + (flap.shape.holes.length > 1 ? "s" : "") + "."] : []),
          ]
        : []),
      "Fit the stays or supports and load-test the open flap before handover. Check it clears the side boxes as it closes.",
    ]);
    if (p.led)
      step("Lighting and cables", [], [
        "Fit the LED strip and driver, run cables to the outlet, and check that the flap closes without pinching them.",
      ]);
    step("Final checks and handover", [], [
      "Flap level and stays secure; " + (p.right && p.drawers ? "drawers run smoothly; " : "") + "all fixings tight; labels removed; surfaces cleaned.",
      "Take photos, and show the client how to open, close and look after the unit.",
    ]);
    return steps;
  }
  root.FSGeometry = Object.freeze({ model, pose, svg, dxf, nest, guide, mountHeight, order, plan, trace, ring, handles, dragValue });
})(globalThis);
