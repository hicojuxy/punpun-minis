// 画布用 content-box，触摸坐标要扣掉边框并按实际显示尺寸换算。
export function canvasPoint(canvas, event, width, height, rect = canvas.getBoundingClientRect()) {
  return [
    (event.clientX - rect.left - canvas.clientLeft) * width / canvas.clientWidth,
    (event.clientY - rect.top - canvas.clientTop) * height / canvas.clientHeight,
  ];
}

// 一次缩放或转屏后，让视口中心仍对着原来的格子。
export function scrollAnchor(size, span, offset) {
  return size <= span ? 0.5 : (offset + span / 2) / size;
}

export function scrollOffset(size, span, anchor) {
  return Math.max(0, Math.min(size - span, size * anchor - span / 2));
}
