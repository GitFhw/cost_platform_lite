import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeWorkbenchPreferences,
  resolveWorkbenchLayout,
  workbenchResizeRange,
  WORKBENCH_LAYOUT_LIMITS as limits,
} from "./workbenchLayout.js";

test("the available workbench container, rather than the browser width, selects the layout", () => {
  assert.equal(resolveWorkbenchLayout(1180).mode, "wide");
  assert.equal(resolveWorkbenchLayout(1179).mode, "medium");
  assert.equal(resolveWorkbenchLayout(720).mode, "medium");
  assert.equal(resolveWorkbenchLayout(719).mode, "narrow");
});

test("wide layouts keep all panels within the container and protect the pricing panel", () => {
  for (const width of [1180, 1280, 1440, 1920, 2560]) {
    for (const sceneWidth of [1, 280, 600, 2400]) {
      for (const masterWidth of [1, 340, 800, 2400]) {
        const layout = resolveWorkbenchLayout(width, { sceneWidth, masterWidth });
        assert.ok(layout.sceneWidth >= limits.sceneMin);
        assert.ok(layout.masterWidth >= limits.masterMin);
        assert.ok(layout.pricingWidth >= limits.pricingMin);
        assert.equal(layout.sceneWidth + layout.masterWidth + layout.pricingWidth + layout.track * 2, width);
        for (const kind of ["scene", "master"]) {
          const range = workbenchResizeRange(layout, kind);
          assert.ok(range.enabled);
          assert.ok(range.min <= range.value && range.value <= range.max);
        }
      }
    }
  }
});

test("temporary narrowing clamps dimensions without changing the saved preference", () => {
  const preference = { sceneWidth: 500, masterWidth: 550 };
  const wide = resolveWorkbenchLayout(1920, preference);
  const reduced = resolveWorkbenchLayout(1180, preference);
  assert.ok(reduced.sceneWidth < wide.sceneWidth);
  assert.ok(reduced.masterWidth < wide.masterWidth);
  assert.deepEqual(preference, { sceneWidth: 500, masterWidth: 550 });
  assert.deepEqual(resolveWorkbenchLayout(1920, preference), wide);
});

test("medium layouts keep both lists usable and reserve a complete pricing row", () => {
  for (const width of [720, 800, 1024, 1179]) {
    for (const sceneWidth of [1, 280, 2400]) {
      for (const height of [1, 620, 1000, 2400]) {
        const layout = resolveWorkbenchLayout(width, { sceneWidth, height, upperRowHeight: 2400 });
        assert.ok(layout.sceneWidth >= limits.sceneMin);
        assert.ok(layout.masterWidth >= limits.masterMin);
        assert.equal(layout.sceneWidth + layout.masterWidth + layout.track, width);
        assert.equal(layout.pricingWidth, width);
        assert.ok(layout.upperRowHeight >= limits.upperRowMin);
        assert.ok(layout.height - layout.upperRowHeight - layout.track >= limits.pricingRowMin);
        assert.equal(workbenchResizeRange(layout, "master").enabled, false);
      }
    }
  }
});

test("each enabled separator can reach both limits without overflowing", () => {
  const fields = { scene: "sceneWidth", master: "masterWidth", rows: "upperRowHeight", height: "height" };
  for (const width of [720, 1024, 1180, 1920]) {
    const initial = resolveWorkbenchLayout(width);
    for (const kind of Object.keys(fields)) {
      const range = workbenchResizeRange(initial, kind);
      if (!range.enabled) continue;
      for (const value of [range.min, range.max]) {
        const result = resolveWorkbenchLayout(width, {
          sceneWidth: initial.sceneWidth,
          masterWidth: initial.masterWidth,
          height: initial.height,
          upperRowHeight: initial.upperRowHeight,
          [fields[kind]]: value,
        });
        assert.equal(workbenchResizeRange(result, kind).value, value);
        if (result.mode === "wide") assert.ok(result.pricingWidth >= limits.pricingMin);
        else assert.ok(result.height - result.upperRowHeight - result.track >= limits.pricingRowMin);
      }
    }
  }
});

test("height follows the viewport until manually resized, with safe per-layout minima", () => {
  assert.equal(resolveWorkbenchLayout(1440, {}, 600).height, 480);
  assert.equal(resolveWorkbenchLayout(1440, {}, 1080).height, 800);
  assert.equal(resolveWorkbenchLayout(1024, {}, 600).height, 760);
  assert.equal(resolveWorkbenchLayout(1440, { height: 860 }, 600).height, 860);
  assert.equal(resolveWorkbenchLayout(1024, { height: 1 }).height, 620);
  assert.equal(resolveWorkbenchLayout(1440, { height: 999999 }).height, 2400);
});

test("small containers use full-width content and natural height without hidden resize targets", () => {
  for (const width of [0, 320, 390, 719]) {
    const layout = resolveWorkbenchLayout(width, { sceneWidth: 2000, masterWidth: 2000, height: 2400 });
    assert.equal(layout.sceneWidth, width);
    assert.equal(layout.masterWidth, width);
    assert.equal(layout.pricingWidth, width);
    assert.equal(layout.height, 0);
    for (const kind of ["scene", "master", "rows", "height"]) {
      assert.equal(workbenchResizeRange(layout, kind).enabled, false);
    }
  }
});

test("invalid stored sizes are ignored and fractional container widths never overflow", () => {
  for (const input of [null, undefined, [], "invalid", { sceneWidth: Infinity, masterWidth: "900", height: -1 }]) {
    assert.deepEqual(normalizeWorkbenchPreferences(input), { sceneWidth: 280, masterWidth: 340, height: undefined, upperRowHeight: undefined });
  }
  assert.equal(resolveWorkbenchLayout(1180.8).width, 1180);
  assert.equal(resolveWorkbenchLayout(NaN).mode, "narrow");
});
