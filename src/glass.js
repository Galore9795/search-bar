'use strict';

// 4x4 Bayer matrix for subtle ordered dithering so shallow shadow gradients never band in 8-bit alpha.
const BAYER4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
];

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// Signed distance outside a rounded rectangle centered at (cx, cy) with half-extents (hx, hy) and radius r.
function roundedRectSdf(px, py, cx, cy, hx, hy, r) {
  const qx = Math.abs(px - cx) - (hx - r);
  const qy = Math.abs(py - cy) - (hy - r);
  const ax = qx > 0 ? qx : 0;
  const ay = qy > 0 ? qy : 0;
  return Math.hypot(ax, ay) + Math.min(Math.max(qx, qy), 0) - r;
}

function sampleChannel(data, width, maxX, maxY, x, y, channel) {
  const fx = clamp(x, 0, maxX);
  const fy = clamp(y, 0, maxY);
  const x0 = fx | 0;
  const y0 = fy | 0;
  const x1 = x0 < maxX ? x0 + 1 : x0;
  const y1 = y0 < maxY ? y0 + 1 : y0;
  const tx = fx - x0;
  const ty = fy - y0;
  const i00 = 4 * (y0 * width + x0) + channel;
  const i10 = 4 * (y0 * width + x1) + channel;
  const i01 = 4 * (y1 * width + x0) + channel;
  const i11 = 4 * (y1 * width + x1) + channel;
  const top = data[i00] + (data[i10] - data[i00]) * tx;
  const bot = data[i01] + (data[i11] - data[i01]) * tx;
  return top + (bot - top) * ty;
}

class GlassMaterial {
  constructor(card, chip) {
    this.surfaces = [card, chip];
    this.shadows = this.surfaces.map(surface => {
      let canvas = surface.querySelector(':scope > .glass-shadow');
      if (!canvas) {
        canvas = document.createElement('canvas');
        canvas.className = 'glass-shadow';
        canvas.setAttribute('aria-hidden', 'true');
        surface.insertBefore(canvas, surface.firstChild);
      }
      return canvas;
    });
    this.frame = 0;
    this.crop = null;
    this.pendingCrop = null;
    this.texture = null;
    this.liveCards = [];
    this.stableCards = [];
    this.layers = {};
    this.geometry = [];
    this.stage = 'compact';
    this.ready = Promise.resolve();
    this.painted = null;
    this.warmTimer = 0;
  }

  setStage(stage) {
    if (this.stage === stage) return;
    this.stage = stage;
    for (const surface of this.surfaces) {
      const canvas = surface.querySelector('.material canvas');
      if (canvas) canvas.dataset.geometry = '';
    }
  }

  measure() {
    const layoutBox = element => {
      let x = 0;
      let y = 0;
      let cur = element;
      while (cur && cur !== document.body && cur !== document.documentElement) {
        x += cur.offsetLeft;
        y += cur.offsetTop;
        cur = cur.offsetParent;
      }
      return { x: Math.round(x), y: Math.round(y), width: element.offsetWidth, height: element.offsetHeight };
    };
    return this.surfaces.filter(surface => !surface.hidden && !surface.classList.contains('is-leaving')).map((surface, idx) => {
      const box = layoutBox(surface);
      const computedRadius = parseFloat(getComputedStyle(surface).borderRadius) || 32;
      const radius = Math.min(Math.round(computedRadius), Math.round(box.height / 2), Math.round(box.width / 2));
      return {
        x: box.x,
        y: box.y,
        width: box.width,
        height: box.height,
        radius: Math.max(8, radius),
        kind: surface === this.surfaces[0] ? (this.stage === 'card' ? 'card' : 'pill') : 'chip',
        surfaceIndex: surface === this.surfaces[0] ? 0 : 1,
        _idx: idx,
      };
    });
  }

  setBackdrop(crop) {
    this.crop = crop;
    this.pendingCrop = crop;
    this.texture = null;
    this.layers = {};
    clearTimeout(this.warmTimer);
    this.painted?.();
    for (const surface of this.surfaces) surface.classList.remove('has-backdrop');
    if (!crop) {
      this.ready = Promise.resolve();
      return this.ready;
    }
    this.ready = new Promise(resolve => { this.painted = resolve; });
    const image = new Image();
    image.onload = () => {
      if (this.pendingCrop !== crop) return;
      this.texture = image;
      this.schedule();
      this.warmTimer = setTimeout(() => {
        if (this.texture !== image) return;
        requestIdleCallback(() => {
          if (this.texture !== image) return;
          this.frostLayer();
          this.sharpLayer();
        }, { timeout: 600 });
      }, 460);
    };
    image.onerror = () => { if (this.pendingCrop === crop) this.painted?.(); };
    image.src = crop.data;
    return this.ready;
  }

  updateBackdrop(crop) {
    if (!crop?.data) return;
    this.pendingCrop = crop;
    const image = new Image();
    image.onload = () => {
      if (this.pendingCrop !== crop) return;
      clearTimeout(this.warmTimer);
      this.crop = crop;
      this.texture = image;
      this.layers = {};
      for (const surface of this.surfaces) {
        const canvas = surface.querySelector('.material canvas');
        if (canvas) canvas.dataset.geometry = '';
      }
      this.schedule();
    };
    image.src = crop.data;
  }

  setLiveBlur(cards) {
    this.liveCards = cards;
    this.updateLiveCards();
  }

  updateLiveCards() {
    this.liveCards = this.stableCards.map((stable, index) => {
      const card = this.liveCards[index];
      return card && ['x', 'y', 'width', 'height', 'radius'].every(key => stable[key] === card[key]) ? card : null;
    });
    for (const surface of this.surfaces) surface.classList.remove('is-live-blur');
    this.stableCards.forEach((stable, index) => {
      const surface = this.surfaces[stable.surfaceIndex ?? index];
      if (surface && this.liveCards[index]) surface.classList.add('is-live-blur');
    });
  }

  setGeometry(geometry, stableCards) {
    this.geometry = geometry;
    this.stableCards = stableCards;
    this.updateLiveCards();
    this.schedule();
  }

  schedule() {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.geometry.forEach((geometry, index) => {
        const surfaceIdx = geometry.surfaceIndex ?? index;
        this.paintShadow(this.shadows[surfaceIdx], geometry, surfaceIdx);
        if (this.texture && this.crop) this.paint(this.surfaces[surfaceIdx], geometry);
      });
      if (this.surfaces[0].classList.contains('has-backdrop')) {
        this.painted?.();
        this.painted = null;
      }
    });
  }

  paintShadow(canvas, position, surfaceIdx) {
    if (!canvas || !position.width || !position.height) return;
    const isChip = surfaceIdx === 1;
    const narrow = position.width < 320;
    const padX = isChip ? 16 : (narrow ? 16 : 30);
    const padTop = isChip ? 10 : 16;
    const padBottom = isChip ? 20 : 34;
    const signature = `${position.width}/${position.height}/${position.radius}/${padX}/${padTop}/${padBottom}`;
    if (canvas.dataset.shadowGeometry === signature) return;
    canvas.dataset.shadowGeometry = signature;

    const w = position.width;
    const h = position.height;
    const r = Math.min(position.radius, h / 2, w / 2);
    const cw = w + padX * 2;
    const ch = h + padTop + padBottom;
    canvas.width = cw;
    canvas.height = ch;
    canvas.style.left = `${-padX}px`;
    canvas.style.top = `${-padTop}px`;
    canvas.style.width = `calc(100% + ${padX * 2}px)`;
    canvas.style.height = `calc(100% + ${padTop + padBottom}px)`;

    const ctx = canvas.getContext('2d');
    const frame = ctx.createImageData(cw, ch);
    const out = frame.data;

    const cardCx = padX + w * 0.5;
    const cardCy = padTop + h * 0.5;
    const cardHx = w * 0.5;
    const cardHy = h * 0.5;

    const oy1 = 1.5;
    const r1 = isChip ? 6.0 : 8.5;
    const alpha1 = isChip ? 0.14 : 0.16;

    const shrink = isChip ? 2 : 3;
    const r2Base = isChip ? 13 : 23;
    const alpha2 = isChip ? 0.14 : 0.16;
    const ambCx = cardCx;
    const ambCy = cardCy + 2.0;
    const ambHx = Math.max(4, cardHx - shrink);
    const ambHy = Math.max(4, cardHy - 1.5);
    const ambR = Math.max(4, r - shrink);

    const invR1 = 1 / r1;
    const invCardHy = 1 / Math.max(1, cardHy);

    for (let y = 0; y < ch; y++) {
      const py = y + 0.5;
      const bayerRow = (y & 3) * 4;
      const dirY = clamp((py - cardCy) * invCardHy, -1, 1);
      const r2 = r2Base * (0.94 + 0.36 * dirY);
      const invR2 = 1 / r2;
      for (let x = 0; x < cw; x++) {
        const px = x + 0.5;
        const dCard = roundedRectSdf(px, py, cardCx, cardCy, cardHx, cardHy, r);
        if (dCard < -1.2) continue;

        let a = 0;
        const d1 = roundedRectSdf(px, py, cardCx, cardCy + oy1, cardHx, cardHy, r);
        if (d1 < r1) {
          const u1 = d1 <= 0 ? 1 : 1 - d1 * invR1;
          a = alpha1 * u1 * u1 * u1;
        }
        const d2 = roundedRectSdf(px, py, ambCx, ambCy, ambHx, ambHy, ambR);
        if (d2 < r2) {
          const u2 = d2 <= 0 ? 1 : 1 - d2 * invR2;
          const u2sq = u2 * u2;
          const a2 = alpha2 * u2sq * u2sq * (2 - u2);
          a = a + a2 - a * a2;
        }
        if (dCard >= -0.2 && dCard < 0.85) {
          const edgeContact = 0.08 * (1 - Math.max(0, dCard) / 0.85);
          a = a + edgeContact - a * edgeContact;
        }
        if (a <= 0.0004) continue;
        const dither = (BAYER4[bayerRow + (x & 3)] + 0.5) / 16 - 0.5;
        const byte = clamp(Math.round(a * 255 + dither * 0.9), 0, 255);
        if (!byte) continue;
        const to = 4 * (y * cw + x);
        out[to] = 4;
        out[to + 1] = 6;
        out[to + 2] = 10;
        out[to + 3] = byte;
      }
    }
    ctx.putImageData(frame, 0, 0);
  }

  pillLayer() {
    if (this.layers.pill) return this.layers.pill;
    const width = Math.max(1, Math.ceil(this.crop.width / 2));
    const height = Math.max(1, Math.ceil(this.crop.height / 2));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.save();
    ctx.filter = 'blur(3px) saturate(145%)';
    ctx.drawImage(this.texture, 0, 0, width, height);
    ctx.filter = 'blur(5.5px) saturate(185%) contrast(105%)';
    ctx.drawImage(this.texture, 0, 0, width, height);
    ctx.restore();
    const layer = ctx.getImageData(0, 0, width, height);
    this.layers.pill = layer;
    return layer;
  }

  sharpLayer() {
    if (this.layers.sharp) return this.layers.sharp;
    const scale = this.crop.scale || 1;
    const cssW = Math.max(1, Math.ceil(this.crop.width / scale));
    const cssH = Math.max(1, Math.ceil(this.crop.height / scale));
    const canvas = document.createElement('canvas');
    canvas.width = cssW;
    canvas.height = cssH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.filter = 'blur(1.6px) saturate(180%) contrast(105%)';
    ctx.drawImage(this.texture, 0, 0, cssW, cssH);
    const layer = ctx.getImageData(0, 0, cssW, cssH);
    this.layers.sharp = layer;
    return layer;
  }

  frostLayer() {
    if (this.layers.frost) return this.layers.frost;
    const scale = this.crop.scale || 1;
    const width = Math.max(1, Math.ceil(this.crop.width / (2 * scale)));
    const height = Math.max(1, Math.ceil(this.crop.height / (2 * scale)));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.filter = 'blur(5.8px) saturate(165%) contrast(104%)';
    ctx.drawImage(this.texture, 0, 0, width, height);
    const layer = ctx.getImageData(0, 0, width, height);
    this.layers.frost = layer;
    return layer;
  }

  paint(surface, position) {
    if (!position.width || !position.height) return;
    const canvas = surface.querySelector('.material canvas');
    const signature = `${position.x}/${position.y}/${position.width}/${position.height}/${position.radius}/${position.kind}`;
    if (canvas.dataset.geometry === signature && surface.classList.contains('has-backdrop')) return;
    canvas.dataset.geometry = signature;
    const scale = this.crop.scale || 1;
    if (position.kind !== 'card') {
      canvas.width = Math.max(1, Math.ceil((position.width * scale) / 2));
      canvas.height = Math.max(1, Math.ceil((position.height * scale) / 2));
    } else {
      canvas.width = position.width;
      canvas.height = position.height;
    }
    canvas.style.height = `${position.height}px`;
    const ctx = canvas.getContext('2d', { alpha: false });
    const frame = ctx.createImageData(canvas.width, canvas.height);
    if (position.kind !== 'card') this.paintPill(frame, position);
    else this.paintObsidianCard(frame, position);
    ctx.putImageData(frame, 0, 0);
    surface.classList.add('has-backdrop');
  }

  paintPill(frame, position) {
    const source = this.pillLayer();
    const scale = this.crop.scale || 1;
    const w = frame.width;
    const h = frame.height;
    const out = frame.data;
    const srcData = source.data;
    const srcW = source.width;
    const maxX = source.width - 1;
    const maxY = source.height - 1;
    const centerX = (w - 1) / 2;
    const centerY = (h - 1) / 2;
    const radius = Math.min((position.radius * scale) / 2, centerY, centerX);
    const rim = 12;
    const originX = (this.crop.x + position.x * scale) / 2;
    const originY = (this.crop.y + position.y * scale) / 2;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = x - centerX;
        const dy = y - centerY;
        const qx = Math.abs(dx) - (centerX - radius);
        const qy = Math.abs(dy) - (centerY - radius);
        const cx = Math.max(qx, 0);
        const cy = Math.max(qy, 0);
        const corner = Math.hypot(cx, cy);
        const distance = radius - corner - Math.min(Math.max(qx, qy), 0);
        const edge = 1 - Math.min(1, Math.max(distance, 0) / rim);
        const curve = edge * edge;
        const bend = 10.5 * curve;
        const disp = 1.7 * curve * edge;
        const normalX = Math.sign(dx) * (corner ? cx / corner : Number(qx > qy));
        const normalY = Math.sign(dy) * (corner ? cy / corner : Number(qy >= qx));
        const baseX = originX + x - dx * .014;
        const baseY = originY + y - dy * .022;
        const gx = Math.min(maxX, Math.max(0, Math.round(baseX - normalX * bend)));
        const gy = Math.min(maxY, Math.max(0, Math.round(baseY - normalY * bend)));
        const to = 4 * (y * w + x);
        if (disp > 0.15) {
          const rx = Math.min(maxX, Math.max(0, Math.round(baseX - normalX * (bend - disp))));
          const ry = Math.min(maxY, Math.max(0, Math.round(baseY - normalY * (bend - disp))));
          const bx = Math.min(maxX, Math.max(0, Math.round(baseX - normalX * (bend + disp))));
          const by = Math.min(maxY, Math.max(0, Math.round(baseY - normalY * (bend + disp))));
          const sheen = Math.round(22 * curve * curve);
          out[to] = Math.min(255, srcData[4 * (ry * srcW + rx)] + sheen);
          out[to + 1] = Math.min(255, srcData[4 * (gy * srcW + gx) + 1] + sheen);
          out[to + 2] = Math.min(255, srcData[4 * (by * srcW + bx) + 2] + sheen);
        } else {
          const from = 4 * (gy * srcW + gx);
          out[to] = srcData[from];
          out[to + 1] = srcData[from + 1];
          out[to + 2] = srcData[from + 2];
        }
        out[to + 3] = 255;
      }
    }
  }

  // Fallback software Obsidian Liquid Glass card: deep obsidian core + luminous translucent bottom dock.
  paintObsidianCard(frame, position) {
    const frost = this.frostLayer();
    const sharp = this.sharpLayer();
    const scale = this.crop.scale || 1;
    const w = frame.width;
    const h = frame.height;
    const out = frame.data;
    const frostData = frost.data;
    const frostW = frost.width;
    const frostMaxX = frostW - 1.001;
    const frostMaxY = frost.height - 1.001;
    const sharpData = sharp.data;
    const sharpW = sharp.width;
    const sharpMaxX = sharpW - 1.001;
    const sharpMaxY = sharp.height - 1.001;
    const centerX = (w - 1) / 2;
    const centerY = (h - 1) / 2;
    const radius = Math.min(position.radius, centerY, centerX);
    const rim = 18;
    const originX = this.crop.x / scale + position.x;
    const originY = this.crop.y / scale + position.y;
    const tintR = 5;
    const tintG = 7;
    const tintB = 11;

    for (let y = 0; y < h; y++) {
      const nyFrac = y / Math.max(1, h - 1);
      // Deep obsidian body (0.89) with softly translucent top (0.76) and luminous frosted bottom dock (0.38).
      let rowTint;
      if (nyFrac < 0.11) {
        rowTint = 0.76 + (0.89 - 0.76) * smoothstep(0, 0.11, nyFrac);
      } else if (nyFrac <= 0.74) {
        rowTint = 0.90;
      } else {
        rowTint = 0.90 - (0.90 - 0.38) * smoothstep(0.74, 0.96, nyFrac);
      }
      const rowKeep = 1 - rowTint;
      const dy = y - centerY;
      const qy = Math.abs(dy) - (centerY - radius);
      const cy = Math.max(qy, 0);
      const baseY = originY + y - dy * 0.010;
      const fyFast = clamp(baseY * 0.5, 0, frostMaxY);
      const y0f = fyFast | 0;
      const y1f = y0f < frostMaxY ? y0f + 1 : y0f;
      const tyf = fyFast - y0f;
      const row0f = y0f * frostW;
      const row1f = y1f * frostW;

      for (let x = 0; x < w; x++) {
        const dx = x - centerX;
        const qx = Math.abs(dx) - (centerX - radius);
        const cx = Math.max(qx, 0);
        const corner = cx || cy ? Math.hypot(cx, cy) : 0;
        const distance = radius - corner - Math.min(Math.max(qx, qy), 0);
        const to = 4 * (y * w + x);

        if (distance >= rim) {
          const fx = clamp((originX + x - dx * 0.008) * 0.5, 0, frostMaxX);
          const x0 = fx | 0;
          const x1 = x0 < frostMaxX ? x0 + 1 : x0;
          const tx = fx - x0;
          const i00 = 4 * (row0f + x0);
          const i10 = 4 * (row0f + x1);
          const i01 = 4 * (row1f + x0);
          const i11 = 4 * (row1f + x1);
          const w00 = (1 - tx) * (1 - tyf);
          const w10 = tx * (1 - tyf);
          const w01 = (1 - tx) * tyf;
          const w11 = tx * tyf;
          const r = frostData[i00] * w00 + frostData[i10] * w10 + frostData[i01] * w01 + frostData[i11] * w11;
          const g = frostData[i00 + 1] * w00 + frostData[i10 + 1] * w10 + frostData[i01 + 1] * w01 + frostData[i11 + 1] * w11;
          const b = frostData[i00 + 2] * w00 + frostData[i10 + 2] * w10 + frostData[i01 + 2] * w01 + frostData[i11 + 2] * w11;
          out[to] = r * rowKeep + tintR * rowTint;
          out[to + 1] = g * rowKeep + tintG * rowTint;
          out[to + 2] = b * rowKeep + tintB * rowTint;
          out[to + 3] = 255;
          continue;
        }

        const edge = 1 - clamp(distance / rim, 0, 1);
        const curve = edge * edge;
        const bend = 9.0 * curve * edge;
        const disp = 1.2 * curve * edge;
        const nx = Math.sign(dx) * (corner ? cx / corner : Number(qx > qy));
        const ny = Math.sign(dy) * (corner ? cy / corner : Number(qy >= qx));

        const baseX = originX + x - dx * 0.008;
        const gx = baseX - nx * bend;
        const gy = baseY - ny * bend;

        const fR = sampleChannel(frostData, frostW, frostMaxX, frostMaxY, gx * 0.5, gy * 0.5, 0);
        const fG = sampleChannel(frostData, frostW, frostMaxX, frostMaxY, gx * 0.5, gy * 0.5, 1);
        const fB = sampleChannel(frostData, frostW, frostMaxX, frostMaxY, gx * 0.5, gy * 0.5, 2);

        const sR = sampleChannel(sharpData, sharpW, sharpMaxX, sharpMaxY, baseX - nx * (bend - disp), baseY - ny * (bend - disp), 0);
        const sG = sampleChannel(sharpData, sharpW, sharpMaxX, sharpMaxY, gx, gy, 1);
        const sB = sampleChannel(sharpData, sharpW, sharpMaxX, sharpMaxY, baseX - nx * (bend + disp), baseY - ny * (bend + disp), 2);

        const sharpMix = Math.min(0.45, curve * edge * 0.55);
        let r = fR + (sR - fR) * sharpMix;
        let g = fG + (sG - fG) * sharpMix;
        let b = fB + (sB - fB) * sharpMix;

        // Slightly more translucent outer meniscus rim so background tints subtly kiss the obsidian edge.
        const localTint = clamp(rowTint - curve * 0.14, 0.30, 0.90);
        const localKeep = 1 - localTint;
        r = r * localKeep + tintR * localTint;
        g = g * localKeep + tintG * localTint;
        b = b * localKeep + tintB * localTint;

        if (distance < 1.65) {
          const rimBand = smoothstep(1.65, 0.25, distance);
          const cornerGlow = Math.abs(nx * ny) * 0.30;
          const topGlow = Math.max(0, -ny) * 0.34;
          const botGlow = Math.max(0, ny) * 0.54;
          const sideGlow = Math.abs(nx) * 0.14;
          const spec = rimBand * Math.min(0.72, Math.max(topGlow, botGlow, sideGlow) + cornerGlow);
          r += (245 - r) * spec;
          g += (249 - g) * spec;
          b += (255 - b) * spec;
        }

        out[to] = r;
        out[to + 1] = g;
        out[to + 2] = b;
        out[to + 3] = 255;
      }
    }
  }
}
