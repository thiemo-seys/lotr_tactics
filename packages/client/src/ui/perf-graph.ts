// The performance stats' graph of frame times (docs/viewer-spec.md section 6, Performance stats): a
// bar for each of the last frames, as tall as it took, against a line at the target frame's time.
// A frame over it is a bar that crosses the line, so it is told by its height as well as its colour.

/** The graph's size in CSS pixels. */
const WIDTH = 96;
const HEIGHT = 24;
/** The frame time at the top of the graph, in milliseconds: longer frames reach it. */
const TOP_MS = 50;

/** Draws `times`, oldest first, against the target frame's time, `targetMs`. */
export function drawGraph(canvas: HTMLCanvasElement, times: readonly number[], targetMs: number): void {
  const ratio = Math.min(devicePixelRatio, 2);
  if (canvas.width !== WIDTH * ratio) {
    canvas.width = WIDTH * ratio;
    canvas.height = HEIGHT * ratio;
  }
  const context = canvas.getContext('2d');
  if (context === null) return;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, WIDTH, HEIGHT);
  const y = (ms: number) => HEIGHT - (Math.min(ms, TOP_MS) / TOP_MS) * HEIGHT;
  const bar = WIDTH / Math.max(times.length, 1);
  times.forEach((ms, i) => {
    context.fillStyle = ms > targetMs * 1.5 ? '#e0715e' : '#c9a35d';
    const top = y(ms);
    context.fillRect(i * bar, top, Math.max(bar - 0.5, 0.5), HEIGHT - top);
  });
  context.strokeStyle = 'rgba(240, 230, 210, 0.7)';
  context.setLineDash([3, 2]);
  context.beginPath();
  context.moveTo(0, Math.round(y(targetMs)) + 0.5);
  context.lineTo(WIDTH, Math.round(y(targetMs)) + 0.5);
  context.stroke();
}
