const WIDTH = 96;
const HEIGHT = 24;
const TOP_MS = 50;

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
