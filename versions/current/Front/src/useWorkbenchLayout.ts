import { computed, onBeforeUnmount, onMounted, ref, watch, type CSSProperties } from "vue";
import {
  clampWorkbenchSize,
  normalizeWorkbenchPreferences,
  resolveWorkbenchLayout,
  workbenchResizeRange,
} from "./workbenchLayout.js";

export type WorkbenchSeparator = "scene" | "master" | "rows" | "height";
export type WorkbenchLayoutMode = "wide" | "medium" | "narrow";

type WorkbenchPreferences = {
  sceneWidth: number;
  masterWidth: number;
  height?: number;
  upperRowHeight?: number;
};

type DragState = {
  kind: WorkbenchSeparator;
  pointerId: number;
  startCoordinate: number;
  startSize: number;
  target: HTMLElement;
  view: Window;
  body: HTMLElement | null;
  previousCursor: string;
  previousUserSelect: string;
};

const separatorLabels: Record<WorkbenchSeparator, string> = {
  scene: "调整场景面板宽度",
  master: "调整费目面板宽度",
  rows: "调整列表与计价面板高度",
  height: "调整工作区高度",
};

export function useWorkbenchLayout(options: { storageKey?: string } = {}) {
  const storageKey = options.storageKey ?? "cost-lite-workbench.layout.v1";
  const workspaceRef = ref<HTMLElement | null>(null);
  const containerWidth = ref(0);
  const viewportHeight = ref(900);
  const preferences = ref<WorkbenchPreferences>(normalizeWorkbenchPreferences({}));
  const isResizing = ref(false);
  let observer: ResizeObserver | undefined;
  let drag: DragState | null = null;
  let mountedView: Window | null = null;

  try {
    if (typeof window !== "undefined") {
      viewportHeight.value = window.innerHeight;
      const saved = window.localStorage.getItem(storageKey);
      if (saved) preferences.value = normalizeWorkbenchPreferences(JSON.parse(saved));
    }
  } catch {
    // Private browsing or an invalid preference must not prevent opening the workbench.
  }

  const resolved = computed(() => resolveWorkbenchLayout(containerWidth.value, preferences.value, viewportHeight.value));
  const layoutMode = computed<WorkbenchLayoutMode>(() => resolved.value.mode as WorkbenchLayoutMode);
  const pricingWidth = computed(() => resolved.value.pricingWidth);
  const layoutStyle = computed<CSSProperties>(() => {
    const layout = resolved.value;
    const style: CSSProperties = {
      "--scene-panel-width": `${layout.sceneWidth}px`,
      "--master-panel-width": `${layout.masterWidth}px`,
      "--pricing-panel-width": `${layout.pricingWidth}px`,
      "--layout-resize-track": `${layout.track}px`,
      height: layout.mode === "narrow" ? "auto" : `${layout.height}px`,
      gridTemplateColumns: "minmax(0, 1fr)",
      gridTemplateRows: "auto",
    };
    if (layout.mode === "wide") {
      style.gridTemplateColumns = `${layout.sceneWidth}px ${layout.track}px ${layout.masterWidth}px ${layout.track}px minmax(0, 1fr)`;
      style.gridTemplateRows = "minmax(0, 1fr)";
    } else if (layout.mode === "medium") {
      style.gridTemplateColumns = `${layout.sceneWidth}px ${layout.track}px minmax(0, 1fr)`;
      style.gridTemplateRows = `${layout.upperRowHeight}px ${layout.track}px minmax(0, 1fr)`;
    }
    return style;
  });

  function savePreferences() {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(preferences.value));
    } catch {
      // Resizing is also available when storage is disabled or full.
    }
  }

  function rememberCurrentWidths() {
    const layout = resolved.value;
    preferences.value = {
      ...preferences.value,
      sceneWidth: layout.sceneWidth,
      ...(layout.mode === "wide" ? { masterWidth: layout.masterWidth } : {}),
    };
  }

  function setSize(kind: WorkbenchSeparator, value: number) {
    const range = workbenchResizeRange(resolved.value, kind);
    if (!range.enabled) return;
    const size = clampWorkbenchSize(value, range.min, range.max);
    const field = { scene: "sceneWidth", master: "masterWidth", rows: "upperRowHeight", height: "height" }[kind];
    preferences.value = { ...preferences.value, [field]: size };
  }

  function finishDrag(persist = true) {
    const previous = drag;
    if (!previous) return;
    drag = null;
    isResizing.value = false;
    previous.view.removeEventListener("pointermove", onPointerMove);
    previous.view.removeEventListener("pointerup", onPointerFinish);
    previous.view.removeEventListener("pointercancel", onPointerFinish);
    previous.view.removeEventListener("blur", onWindowBlur);
    if (previous.body) {
      previous.body.style.cursor = previous.previousCursor;
      previous.body.style.userSelect = previous.previousUserSelect;
    }
    try {
      if (previous.target.hasPointerCapture(previous.pointerId)) previous.target.releasePointerCapture(previous.pointerId);
    } catch {
      // The handle may have been removed by a responsive layout change.
    }
    if (persist) savePreferences();
  }

  function onPointerMove(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    event.preventDefault();
    const horizontal = drag.kind === "scene" || drag.kind === "master";
    const coordinate = horizontal ? event.clientX : event.clientY;
    setSize(drag.kind, drag.startSize + coordinate - drag.startCoordinate);
  }

  function onPointerFinish(event: PointerEvent) {
    if (drag && event.pointerId === drag.pointerId) finishDrag();
  }

  function onWindowBlur() {
    finishDrag();
  }

  function onPointerDown(kind: WorkbenchSeparator, event: PointerEvent) {
    const range = workbenchResizeRange(resolved.value, kind);
    if (!range.enabled || event.button !== 0 || event.isPrimary === false) return;
    finishDrag();
    const target = event.currentTarget as HTMLElement | null;
    const view = target?.ownerDocument.defaultView;
    if (!target || !view) return;
    event.preventDefault();
    target.focus({ preventScroll: true });
    rememberCurrentWidths();
    const horizontal = kind === "scene" || kind === "master";
    const body = target.ownerDocument.body;
    drag = {
      kind,
      pointerId: event.pointerId,
      startCoordinate: horizontal ? event.clientX : event.clientY,
      startSize: range.value,
      target,
      view,
      body,
      previousCursor: body?.style.cursor ?? "",
      previousUserSelect: body?.style.userSelect ?? "",
    };
    isResizing.value = true;
    if (body) {
      body.style.cursor = horizontal ? "col-resize" : "row-resize";
      body.style.userSelect = "none";
    }
    view.addEventListener("pointermove", onPointerMove, { passive: false });
    view.addEventListener("pointerup", onPointerFinish);
    view.addEventListener("pointercancel", onPointerFinish);
    view.addEventListener("blur", onWindowBlur);
    try {
      target.setPointerCapture(event.pointerId);
    } catch {
      // Window listeners still allow the drag to end if pointer capture is unavailable.
    }
  }

  function onKeyDown(kind: WorkbenchSeparator, event: KeyboardEvent) {
    const range = workbenchResizeRange(resolved.value, kind);
    if (!range.enabled) return;
    const horizontal = kind === "scene" || kind === "master";
    const decrease = horizontal ? "ArrowLeft" : "ArrowUp";
    const increase = horizontal ? "ArrowRight" : "ArrowDown";
    const step = event.shiftKey ? 40 : 16;
    let value: number;
    if (event.key === decrease) value = range.value - step;
    else if (event.key === increase) value = range.value + step;
    else if (event.key === "Home") value = range.min;
    else if (event.key === "End") value = range.max;
    else return;
    event.preventDefault();
    rememberCurrentWidths();
    setSize(kind, value);
    savePreferences();
  }

  function resetSeparator(kind: WorkbenchSeparator) {
    finishDrag(false);
    const next = { ...preferences.value };
    if (kind === "scene") next.sceneWidth = 280;
    else if (kind === "master") next.masterWidth = 340;
    else if (kind === "height") delete next.height;
    else delete next.upperRowHeight;
    preferences.value = next;
    savePreferences();
  }

  function separatorProps(kind: WorkbenchSeparator, controls?: string) {
    const range = workbenchResizeRange(resolved.value, kind);
    return {
      role: "separator",
      tabindex: range.enabled ? 0 : -1,
      "aria-orientation": kind === "scene" || kind === "master" ? "vertical" : "horizontal",
      "aria-label": separatorLabels[kind],
      "aria-controls": controls,
      "aria-disabled": !range.enabled,
      "aria-valuemin": range.min,
      "aria-valuemax": range.max,
      "aria-valuenow": range.value,
      "aria-valuetext": `${range.value} 像素`,
      title: `${separatorLabels[kind]}；拖动或使用方向键，双击恢复默认`,
      onPointerdown: (event: PointerEvent) => onPointerDown(kind, event),
      onLostpointercapture: onPointerFinish,
      onKeydown: (event: KeyboardEvent) => onKeyDown(kind, event),
      onDblclick: () => resetSeparator(kind),
    };
  }

  function resetLayout() {
    finishDrag(false);
    preferences.value = normalizeWorkbenchPreferences({});
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      // Defaults work without local storage.
    }
  }

  function measureContainer() {
    const element = workspaceRef.value;
    if (!element) return;
    const view = element.ownerDocument.defaultView;
    const style = view?.getComputedStyle(element);
    containerWidth.value = Math.max(0, element.clientWidth
      - (Number.parseFloat(style?.paddingLeft ?? "0") || 0)
      - (Number.parseFloat(style?.paddingRight ?? "0") || 0));
  }

  function measureViewport() {
    if (mountedView) viewportHeight.value = mountedView.innerHeight;
    measureContainer();
  }

  watch(workspaceRef, (element) => {
    finishDrag();
    observer?.disconnect();
    if (!element) {
      containerWidth.value = 0;
      return;
    }
    measureContainer();
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver((entries) => {
        const entry = entries.find((item) => item.target === workspaceRef.value);
        if (entry) containerWidth.value = Math.max(0, entry.contentRect.width);
      });
      observer.observe(element);
    }
  }, { flush: "post" });

  watch(layoutMode, () => finishDrag());

  onMounted(() => {
    mountedView = workspaceRef.value?.ownerDocument.defaultView ?? window;
    mountedView.addEventListener("resize", measureViewport);
    measureViewport();
  });

  onBeforeUnmount(() => {
    finishDrag();
    observer?.disconnect();
    mountedView?.removeEventListener("resize", measureViewport);
  });

  return { workspaceRef, layoutMode, layoutStyle, pricingWidth, isResizing, separatorProps, resetLayout };
}
