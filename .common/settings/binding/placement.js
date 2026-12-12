// Shade the surrounding inspector and position the picker on the roomier side of its card.
export function createPlacement({ picker, inspector, pickerShade, shadePanels, getOwner, closePicker }) {
  function shadeInspector(rect, width, height) {
    const sidebar = inspector.getBoundingClientRect();
    const left = Math.max(0, sidebar.left),
      top = Math.max(0, sidebar.top);
    const right = Math.min(width, sidebar.right),
      bottom = Math.min(height, sidebar.bottom);
    const bound = (x, min, max) => Math.min(max, Math.max(min, x));
    const x1 = bound(rect.left, left, right),
      x2 = bound(rect.right, left, right);
    const y1 = bound(rect.top, top, bottom),
      y2 = bound(rect.bottom, top, bottom);
    const panels = [
      [left, top, right - left, y1 - top],
      [left, y2, right - left, bottom - y2],
      [left, y1, x1 - left, y2 - y1],
      [x2, y1, right - x2, y2 - y1]
    ];
    shadePanels.forEach((panel, i) => {
      const [x, y, w, h] = panels[i];
      Object.assign(panel.style, {
        left: x + "px",
        top: y + "px",
        width: Math.max(0, w) + "px",
        height: Math.max(0, h) + "px"
      });
    });
    pickerShade.hidden = right <= left || bottom <= top;
  }

  function positionPicker() {
    if (!picker.open) {
      return;
    }
    const activePick = getOwner();
    if (!activePick?.card.isConnected) {
      closePicker();
      return;
    }
    const rect = activePick.card.getBoundingClientRect();
    const viewport = document.documentElement;
    const width = viewport.clientWidth || innerWidth;
    const height = viewport.clientHeight || innerHeight;
    shadeInspector(rect, width, height);
    const gap = 7,
      pad = 8;
    const below = height - rect.bottom - gap - pad;
    const above = rect.top - gap - pad;
    const useBelow = below >= Math.min(290, height / 2) || below >= above;
    picker.dataset.placement = useBelow ? "below" : "above";
    picker.style.setProperty("--available", Math.max(100, useBelow ? below : above) + "px");
    const size = picker.getBoundingClientRect();
    picker.style.left = Math.max(pad, Math.min(rect.left, width - size.width - pad)) + "px";
    picker.style.top =
      (useBelow ? Math.max(pad, rect.bottom + gap) : Math.max(pad, rect.top - size.height - gap)) + "px";
  }

  return positionPicker;
}
