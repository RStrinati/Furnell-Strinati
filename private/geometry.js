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
    return {
      schema: "fs.product.geometry.v1",
      product: "FS02",
      unit: "mm",
      status: "CONCEPT_RFQ_ONLY",
      axes: "x width, y depth from wall, z height",
      components,
      parameters: { ...p },
    };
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
    const all = faces.flatMap((f) => f.pp),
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
  root.FSGeometry = Object.freeze({ model, pose, svg, dxf });
})(globalThis);
