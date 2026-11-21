export interface OwlPose {
  mood: 'calm' | 'focus' | 'happy';
  lookX: number;
  lookY: number;
  palette: 'ember' | 'moss';
  reducedMotion: boolean;
}

export interface FallbackHandle {
  canvas: HTMLCanvasElement;
  setPose(pose: OwlPose): void;
  dispose(): void;
}

/**
 * Honest development drawing used only while the authored owl-companion.riv is
 * unavailable. This is not Rive and must not close the Rive acceptance gate.
 */
export function startFallbackCanvas(container: HTMLElement): FallbackHandle {
  const doc = container.ownerDocument;
  const canvas = doc.createElement('canvas');
  canvas.className = 'owl-character';
  canvas.width = 420;
  canvas.height = 420;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Owl companion preview');
  const label = doc.createElement('div');
  label.className = 'owl-fallback-label';
  label.textContent = 'Development owl — final Rive artwork pending';
  container.append(canvas, label);
  const context = canvas.getContext('2d');
  let last = '';
  let disposed = false;
  let currentPose: OwlPose = {mood: 'calm', lookX: 0, lookY: 0, palette: 'ember', reducedMotion: true};

  function draw(pose: OwlPose): void {
    if (disposed || context === null) return;
    currentPose = pose;
    const dpr = Math.min(window.devicePixelRatio || 1, 4);
    const rect = canvas.getBoundingClientRect();
    const cssSize = Math.max(240, Math.floor(rect.width || canvas.clientWidth || 420));
    const targetBuffer = Math.round(cssSize * dpr);
    if (canvas.width !== targetBuffer || canvas.height !== targetBuffer) {
      canvas.width = targetBuffer;
      canvas.height = targetBuffer;
    }
    const key = JSON.stringify([pose, targetBuffer]);
    if (key === last) return;
    last = key;
    const scale = cssSize / 420;
    context.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    const ember = pose.palette === 'ember';
    const body = ember ? '#6d4b3b' : '#385b49';
    const wing = ember ? '#966b53' : '#527961';
    const face = ember ? '#efd4ad' : '#d7e6c4';
    const accent = pose.mood === 'happy' ? '#f4c95d' : pose.mood === 'focus' ? '#79ceb0' : '#e9a979';
    const cx = 210 + pose.lookX * 10, cy = 210 + pose.lookY * 8;
    context.clearRect(0, 0, 420, 420);
    context.fillStyle = 'rgba(20, 31, 48, .12)';
    context.beginPath();
    context.ellipse(210, 380, 112, 18, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = body;
    context.beginPath();
    context.ellipse(cx, cy, 126, 148, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = wing;
    context.beginPath();
    context.ellipse(cx - 95, cy + 18, 45, 94, -.28, 0, Math.PI * 2);
    context.ellipse(cx + 95, cy + 18, 45, 94, .28, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = face;
    context.beginPath();
    context.ellipse(cx - 43, cy - 45, 50, 57, 0, 0, Math.PI * 2);
    context.ellipse(cx + 43, cy - 45, 50, 57, 0, 0, Math.PI * 2);
    context.fill();
    const eyeY = cy - 49 + pose.lookY * 5;
    const eyeX = cx + pose.lookX * 9;
    context.fillStyle = '#172238';
    context.beginPath();
    context.arc(eyeX - 43, eyeY, 17, 0, Math.PI * 2);
    context.arc(eyeX + 43, eyeY, 17, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#f8e9b5';
    context.beginPath();
    context.arc(eyeX - 38, eyeY - 6, 5, 0, Math.PI * 2);
    context.arc(eyeX + 48, eyeY - 6, 5, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = accent;
    context.beginPath();
    context.moveTo(cx, cy - 22);
    context.lineTo(cx + 19, cy + 1);
    context.lineTo(cx, cy + 17);
    context.lineTo(cx - 19, cy + 1);
    context.closePath();
    context.fill();
    context.strokeStyle = '#f0cd8a';
    context.lineWidth = 14;
    for (const x of [cx - 61, cx + 61]) {
      context.beginPath();
      context.moveTo(x, cy + 91);
      context.lineTo(x, cy + 130 + (pose.reducedMotion ? 0 : Math.sin(performance.now() / 350) * 5));
      context.stroke();
    }
  }

  draw({mood: 'calm', lookX: 0, lookY: 0, palette: 'ember', reducedMotion: true});
  const resizeObserver = new ResizeObserver(() => {
    if (!disposed) {
      last = '';
      draw(currentPose);
    }
  });
  resizeObserver.observe(canvas);
  return {
    canvas,
    setPose: draw,
    dispose() {
      if (disposed) return;
      disposed = true;
      resizeObserver.disconnect();
      canvas.remove();
      label.remove();
    },
  };
}
