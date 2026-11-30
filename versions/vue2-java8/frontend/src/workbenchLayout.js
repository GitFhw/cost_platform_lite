export const WORKBENCH_LAYOUT_LIMITS = Object.freeze({
  track: 10,
  wideBreakpoint: 1180,
  mediumBreakpoint: 720,
  sceneMin: 240,
  masterMin: 300,
  pricingMin: 500,
  upperRowMin: 260,
  pricingRowMin: 320,
  wideHeightMin: 480,
  mediumHeightMin: 620,
  heightMax: 2400,
});

export const DEFAULT_WORKBENCH_PREFERENCES = Object.freeze({
  sceneWidth: 280,
  masterWidth: 340,
});

export function clampWorkbenchSize(value, minimum, maximum) {
  return Math.round(Math.min(Math.max(value, minimum), Math.max(minimum, maximum)));
}

function validSize(value, maximum) {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.min(value, maximum)
    : undefined;
}

/** Storage data is optional and may have been edited or written by an older version. */
export function normalizeWorkbenchPreferences(value) {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  return {
    sceneWidth: validSize(source.sceneWidth, 2400) ?? DEFAULT_WORKBENCH_PREFERENCES.sceneWidth,
    masterWidth: validSize(source.masterWidth, 2400) ?? DEFAULT_WORKBENCH_PREFERENCES.masterWidth,
    height: validSize(source.height, WORKBENCH_LAYOUT_LIMITS.heightMax),
    upperRowHeight: validSize(source.upperRowHeight, WORKBENCH_LAYOUT_LIMITS.heightMax),
  };
}

/** Resolve actual sizes without overwriting the user preference on a temporary shrink. */
export function resolveWorkbenchLayout(containerWidth, preferences = {}, viewportHeight = 900) {
  const limits = WORKBENCH_LAYOUT_LIMITS;
  const width = Number.isFinite(containerWidth) ? Math.max(0, Math.floor(containerWidth)) : 0;
  const viewport = Number.isFinite(viewportHeight) ? Math.max(0, viewportHeight) : 900;
  const preferred = normalizeWorkbenchPreferences(preferences);
  const mode = width >= limits.wideBreakpoint ? "wide" : width >= limits.mediumBreakpoint ? "medium" : "narrow";
  let sceneWidth = width;
  let masterWidth = width;
  let pricingWidth = width;

  if (mode === "wide") {
    const availableForLists = width - limits.track * 2 - limits.pricingMin;
    sceneWidth = clampWorkbenchSize(preferred.sceneWidth, limits.sceneMin, availableForLists - limits.masterMin);
    masterWidth = clampWorkbenchSize(preferred.masterWidth, limits.masterMin, availableForLists - sceneWidth);
    pricingWidth = width - sceneWidth - masterWidth - limits.track * 2;
  } else if (mode === "medium") {
    sceneWidth = clampWorkbenchSize(preferred.sceneWidth, limits.sceneMin, width - limits.track - limits.masterMin);
    masterWidth = width - sceneWidth - limits.track;
  }

  let height = 0;
  let upperRowHeight = 0;
  if (mode !== "narrow") {
    const automaticHeight = mode === "wide"
      ? clampWorkbenchSize(viewport - 280, limits.wideHeightMin, 1000)
      : clampWorkbenchSize(viewport - 220, 760, 1200);
    height = clampWorkbenchSize(
      preferred.height ?? automaticHeight,
      mode === "wide" ? limits.wideHeightMin : limits.mediumHeightMin,
      limits.heightMax,
    );
    if (mode === "medium") {
      upperRowHeight = clampWorkbenchSize(
        preferred.upperRowHeight ?? Math.min(height * 0.4, 400),
        limits.upperRowMin,
        height - limits.track - limits.pricingRowMin,
      );
    }
  }

  return { mode, width, sceneWidth, masterWidth, pricingWidth, height, upperRowHeight, track: limits.track };
}

/** Both pointer and keyboard resizing use the same current constraints. */
export function workbenchResizeRange(layout, kind) {
  const limits = WORKBENCH_LAYOUT_LIMITS;
  const disabled = { enabled: false, min: 0, max: 0, value: 0 };
  if (layout.mode === "narrow") return disabled;
  if (kind === "scene") {
    return {
      enabled: true,
      min: limits.sceneMin,
      max: layout.mode === "wide"
        ? layout.width - limits.track * 2 - layout.masterWidth - limits.pricingMin
        : layout.width - limits.track - limits.masterMin,
      value: layout.sceneWidth,
    };
  }
  if (kind === "master" && layout.mode === "wide") {
    return {
      enabled: true,
      min: limits.masterMin,
      max: layout.width - limits.track * 2 - layout.sceneWidth - limits.pricingMin,
      value: layout.masterWidth,
    };
  }
  if (kind === "rows" && layout.mode === "medium") {
    return {
      enabled: true,
      min: limits.upperRowMin,
      max: layout.height - limits.track - limits.pricingRowMin,
      value: layout.upperRowHeight,
    };
  }
  if (kind === "height") {
    return {
      enabled: true,
      min: layout.mode === "wide" ? limits.wideHeightMin : limits.mediumHeightMin,
      max: limits.heightMax,
      value: layout.height,
    };
  }
  return disabled;
}
