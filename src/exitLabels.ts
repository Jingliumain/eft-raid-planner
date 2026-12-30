// Measure labels in viewport pixels after Leaflet moves the markers. Keep
// captions away from task numbers and the visible exit icons.
type Box = Pick<DOMRect, "left" | "right" | "top" | "bottom">;
const overlaps = (a: Box, b: Box) =>
  a.left < b.right + 3 &&
  a.right > b.left - 3 &&
  a.top < b.bottom + 3 &&
  a.bottom > b.top - 3;

function placements(pin: Box, label: DOMRect, view: Box, reserved: Box[]) {
  const x = (pin.left + pin.right) / 2,
    y = (pin.top + pin.bottom) / 2;
  if (x < view.left || x > view.right || y < view.top || y > view.bottom)
    return [];
  const { width: w, height: h } = label;
  const left = Math.max(view.left + 5, Math.min(x - w / 2, view.right - w - 5));
  const above = pin.top - h - 4,
    below = pin.bottom + 4;
  // Prefer the outside of the map to leave the raid area visible.
  const dx = x - (view.left + view.right) / 2,
    dy = y - (view.top + view.bottom) / 2;
  const side = [dx < 0 ? pin.left - w - 4 : pin.right + 4, y - h / 2];
  const end = [left, dy < 0 ? above : below];
  const options = [
    ...(Math.abs(dx) > Math.abs(dy) * 0.65 ? [side, end] : [end, side]),
    [left, dy < 0 ? below : above],
    [dx < 0 ? pin.right + 4 : pin.left - w - 4, y - h / 2],
    [x - 10, below],
    [x - w + 10, below],
    [x - 10, above],
    [x - w + 10, above],
  ];
  return options
    .map(([left, top]) => ({ left, top, right: left + w, bottom: top + h }))
    .filter(
      (b) =>
        b.left >= view.left + 4 &&
        b.right <= view.right - 4 &&
        b.top >= view.top + 4 &&
        b.bottom <= view.bottom - 4 &&
        !reserved.some((obstacle) => overlaps(b, obstacle)),
    );
}

export function layoutExitLabels(canvas: HTMLElement) {
  const surface = canvas.parentElement;
  if (!surface || !surface.hasAttribute("data-names")) return;
  const view = canvas.getBoundingClientRect();
  const reserved = Array.from(
    surface.querySelectorAll(
      ".pin, .pin-floor, .pin-count, .task-toggle, .map-expand, .leaflet-control-zoom, .fit, .compare-toggle, .floor-rail, .credit, .mapmsg",
    ),
    (el) => el.getBoundingClientRect(),
  ).filter((b) => b.width && b.height && overlaps(b, view));
  const labels = Array.from(
    canvas.querySelectorAll<HTMLElement>(".exit-name"),
    (el) => {
      const pin = el.closest(".exit-pin")!.getBoundingClientRect();
      return {
        el,
        pin,
        options: placements(pin, el.getBoundingClientRect(), view, reserved),
      };
    },
  );
  // Give the most constrained markers first choice. Crowded names remain
  // accessible via the exit list, popup and keyboard focus.
  const occupied: Box[] = [];
  const placed = new Map<string, Box>();
  for (const { el, pin, options } of labels.sort(
    (a, b) => a.options.length - b.options.length,
  )) {
    // Nearby PMC and SCAV exits can have the same name. Keep both
    // interactive markers, but print the name once until zoom separates them.
    const name = el.textContent || "";
    const other = placed.get(name);
    const duplicate =
      other &&
      Math.hypot(pin.left - other.left, pin.top - other.top) < pin.width * 1.65;
    const box =
      !duplicate &&
      options.find((b) => !occupied.some((other) => overlaps(b, other)));
    el.toggleAttribute("data-placed", !!box);
    if (!box) continue;
    occupied.push(box);
    placed.set(name, pin);
    el.style.left = Math.round(box.left - pin.left) + "px";
    el.style.top = Math.round(box.top - pin.top) + "px";
  }
}
