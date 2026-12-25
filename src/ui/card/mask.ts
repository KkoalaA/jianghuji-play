const maskCache = new Map<string, string>();

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, n));
}

export function applyCalligraphyMask(
  stageEl: HTMLElement,
  imgEl: HTMLImageElement,
  onError?: () => void,
): void {
  const key = imgEl.currentSrc || imgEl.src;
  const cached = maskCache.get(key);
  if (cached) {
    stageEl.style.setProperty('--calligraphy', `url("${cached}")`);
    stageEl.classList.add('ready');
    return;
  }

  try {
    if (!imgEl.naturalWidth || !imgEl.naturalHeight) return;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(imgEl.naturalWidth * 0.64));
    canvas.height = Math.max(1, Math.round(imgEl.naturalHeight * 0.1026));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      onError?.();
      return;
    }
    ctx.drawImage(
      imgEl,
      imgEl.naturalWidth * 0.18,
      imgEl.naturalHeight * 0.8428,
      imgEl.naturalWidth * 0.64,
      imgEl.naturalHeight * 0.1026,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    const raster = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const pixels = raster.data;
    for (let i = 0; i < pixels.length; i += 4) {
      const brightness = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
      pixels[i + 3] = clampByte((175 - brightness) * 2);
    }
    ctx.putImageData(raster, 0, 0);
    const dataUrl = canvas.toDataURL();
    maskCache.set(key, dataUrl);
    stageEl.style.setProperty('--calligraphy', `url("${dataUrl}")`);
    stageEl.classList.add('ready');
  } catch {
    stageEl.classList.remove('ready');
    onError?.();
  }
}
