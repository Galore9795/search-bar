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
// Negative inside, 0 on boundary, positive outside.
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
  constructor(composer, deck) {
    this.surfaces = [composer, deck];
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
    this.ready = Promise.resolve();
    this.painted = null;
    this.warmTimer = 0;
  }

  measure() {
    // A surface on its way out no longer takes clicks or needs a fresh backdrop.
    return this.surfaces.filter(surface => !surface.hidden && !surface.classList.contains('is-leaving')).map(surface => ({
      x: Math.round(surface.offsetParent.offsetLeft + surface.offsetLeft),
      y: Math.round(surface.offsetParent.offsetTop + surface.offsetTop),
      width: surface.offsetWidth,
      height: surface.offsetHeight,
      radius: surface === this.surfaces[0] ? Math.round(surface.offsetHeight / 2) : 26,
    }));
  }

  // Resolves once the composer has its backdrop, so the summon can start fully dressed.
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
      // Wait for the summon spring to settle before warming the expanded panel layers.
      this.warmTimer = setTimeout(() => {
        if (this.texture !== image) return;
        requestIdleCallback(() => {
          if (this.texture !== image) return;
          this.frostLayer();
          this.sharpLayer();
        }, { timeout: 600 });
      }, 480);
    };
    image.onerror = () => { if (this.pendingCrop === crop) this.painted?.(); };
    image.src = crop.data;
    return this.ready;
  }

  // Seamless live backdrop update while visible: swaps texture in place with zero flash.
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
    for (const [index, surface] of this.surfaces.entries()) {
      surface.classList.toggle('is-live-blur', Boolean(this.liveCards[index]));
    }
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
        this.paintShadow(this.shadows[index], geometry, index);
        if (this.texture && this.crop) this.paint(this.surfaces[index], geometry, index);
      });
      if (this.surfaces[0].classList.contains('has-backdrop')) {
        this.painted?.();
        this.painted = null;
      }
    });
  }

  // Custom compact-support C2 SDF elevation shadow with Bayer dithering.
  // Guaranteed to hit exact alpha=0 well inside the transparent window margins (no hard cutoff or banding).
  paintShadow(canvas, position, index) {
    if (!canvas || !position.width || !position.height) return;
    const isComposer = index === 0;
    const narrow = position.width < 460;
    const padX = narrow ? 14 : (isComposer ? 26 : 30);
    const padTop = narrow ? 12 : (isComposer ? 14 : 16);
    const padBottom = narrow ? 28 : (isComposer ? 30 : 34);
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

    // Card rect in shadow-canvas coordinates.
    const cardCx = padX + w * 0.5;
    const cardCy = padTop + h * 0.5;
    const cardHx = w * 0.5;
    const cardHy = h * 0.5;

    // Lobe 1: tight grounding contact shadow directly beneath the rim.
    const oy1 = 1.5;
    const r1 = isComposer ? 7.0 : 8.0;
    const alpha1 = isComposer ? 0.14 : 0.10;

    // Lobe 2: strictly monotonic compact-support ambient elevation shadow (zero flat shelf, exact 0 well inside margins).
    // Aligned to the bottom/side rim with directional reach (deeper below, sleeker on sides/top).
    const shrink = narrow ? 2 : 3;
    const r2Base = narrow ? 14 : (isComposer ? 19 : 23);
    const alpha2 = isComposer ? 0.14 : 0.12;
    const ambCx = cardCx;
    const ambCy = cardCy + 1.5;
    const ambHx = Math.max(4, cardHx - shrink);
    const ambHy = Math.max(4, cardHy - 1.5);
    const ambR = Math.max(4, r - shrink);

    const invR1 = 1 / r1;
    const invCardHy = 1 / Math.max(1, cardHy);

    for (let y = 0; y < ch; y++) {
      const py = y + 0.5;
      const bayerRow = (y & 3) * 4;
      // Smooth vertical asymmetry: reaches further downward (~1.30x) and tighter upward (~0.62x).
      const dirY = clamp((py - cardCy) * invCardHy, -1, 1);
      const r2 = r2Base * (0.96 + 0.34 * dirY);
      const invR2 = 1 / r2;
      for (let x = 0; x < cw; x++) {
        const px = x + 0.5;
        const dCard = roundedRectSdf(px, py, cardCx, cardCy, cardHx, cardHy, r);
        // Skip interior of the glass surface so the shadow never tints translucent glass.
        if (dCard < -1.2) continue;

        let a = 0;
        // Contact shadow lobe
        const d1 = roundedRectSdf(px, py, cardCx, cardCy + oy1, cardHx, cardHy, r);
        if (d1 < r1) {
          const u1 = d1 <= 0 ? 1 : 1 - d1 * invR1;
          a = alpha1 * u1 * u1 * u1;
        }

        // Ambient float shadow lobe (strictly monotonic C2 quartic-cubic -> exact 0 at d2 >= r2)
        const d2 = roundedRectSdf(px, py, ambCx, ambCy, ambHx, ambHy, ambR);
        if (d2 < r2) {
          const u2 = d2 <= 0 ? 1 : 1 - d2 * invR2;
          const u2sq = u2 * u2;
          const a2 = alpha2 * u2sq * u2sq * (2 - u2);
          a = a + a2 - a * a2;
        }

        // Subtle 0.7px glass contact contour on the expanded slab so the bright bottom rim pops on pure white.
        if (!isComposer && dCard >= -0.2 && dCard < 0.85) {
          const edgeContact = 0.09 * (1 - Math.max(0, dCard) / 0.85);
          a = a + edgeContact - a * edgeContact;
        }

        if (a <= 0.0004) continue;
        // 4x4 Bayer ordered dithering removes 8-bit contour rings completely on bright white backgrounds.
        const dither = (BAYER4[bayerRow + (x & 3)] + 0.5) / 16 - 0.5;
        const byte = clamp(Math.round(a * 255 + dither * 0.9), 0, 255);
        if (!byte) continue;
        const to = 4 * (y * cw + x);
        out[to] = 8;
        out[to + 1] = 12;
        out[to + 2] = 18;
        out[to + 3] = byte;
      }
    }
    ctx.putImageData(frame, 0, 0);
  }

  // Original creamy optical blur layer for the composer pill (half physical resolution, matching bae90b6).
  composerLayer() {
    if (this.layers.composer) return this.layers.composer;
    const width = Math.max(1, Math.ceil(this.crop.width / 2));
    const height = Math.max(1, Math.ceil(this.crop.height / 2));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.save();
    ctx.filter = 'blur(3px) saturate(140%)';
    ctx.drawImage(this.texture, 0, 0, width, height);
    ctx.filter = 'blur(5.5px) saturate(185%) contrast(105%)';
    ctx.drawImage(this.texture, 0, 0, width, height);
    ctx.restore();
    const layer = ctx.getImageData(0, 0, width, height);
    this.layers.composer = layer;
    return layer;
  }

  // CSS-DIP normalized sharp refraction layer for the expanded glass meniscus bevel.
  sharpLayer() {
    if (this.layers.sharp) return this.layers.sharp;
    const scale = this.crop.scale || 1;
    const cssW = Math.max(1, Math.ceil(this.crop.width / scale));
    const cssH = Math.max(1, Math.ceil(this.crop.height / scale));
    const canvas = document.createElement('canvas');
    canvas.width = cssW;
    canvas.height = cssH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.filter = 'blur(1.5px) saturate(185%) contrast(106%)';
    ctx.drawImage(this.texture, 0, 0, cssW, cssH);
    const layer = ctx.getImageData(0, 0, cssW, cssH);
    this.layers.sharp = layer;
    return layer;
  }

  // Half-CSS-DIP frosted layer for creamy optical diffusion inside the expanded slab.
  frostLayer() {
    if (this.layers.frost) return this.layers.frost;
    const scale = this.crop.scale || 1;
    const width = Math.max(1, Math.ceil(this.crop.width / (2 * scale)));
    const height = Math.max(1, Math.ceil(this.crop.height / (2 * scale)));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.filter = 'blur(5.4px) saturate(165%) contrast(103%)';
    ctx.drawImage(this.texture, 0, 0, width, height);
    const layer = ctx.getImageData(0, 0, width, height);
    this.layers.frost = layer;
    return layer;
  }

  paint(surface, position, index) {
    if (!position.width || !position.height) return;
    const canvas = surface.querySelector('.material canvas');
    const signature = Object.values(position).join('/');
    if (canvas.dataset.geometry === signature && surface.classList.contains('has-backdrop')) return;
    canvas.dataset.geometry = signature;
    const scale = this.crop.scale || 1;
    if (index === 0) {
      canvas.width = Math.ceil((position.width * scale) / 2);
      canvas.height = Math.ceil((position.height * scale) / 2);
    } else {
      canvas.width = position.width;
      canvas.height = position.height;
    }
    // Pin the painted height so a surface changing size crops the backdrop instead of stretching it.
    canvas.style.height = `${position.height}px`;
    const ctx = canvas.getContext('2d', { alpha: false });
    const frame = ctx.createImageData(canvas.width, canvas.height);
    if (index === 0) this.paintComposer(frame, position);
    else this.paintDeck(frame, position);
    ctx.putImageData(frame, 0, 0);
    surface.classList.add('has-backdrop');
  }

  // Original translucent Liquid Glass composer pill (matching bae90b6).
  paintComposer(frame, position) {
    const source = this.composerLayer();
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
    const rim = 11;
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
        const bend = 9.5 * curve;
        const disp = 1.8 * curve * edge;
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
          const sheen = Math.round(24 * curve * curve);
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

  // Frosted Liquid Glass slab with a crystal-sharp refractive meniscus bezel and Fresnel rim.
  paintDeck(frame, position) {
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

    // Sample backdrop luminance sparsely so glass density adapts cleanly across white & dark themes.
    let lumaSum = 0;
    let lumaCount = 0;
    const stepX = Math.max(24, Math.floor(w / 10));
    const stepY = Math.max(24, Math.floor(h / 8));
    for (let sy = stepY >> 1; sy < h; sy += stepY) {
      const fy = clamp(Math.round((originY + sy) * 0.5), 0, frost.height - 1);
      for (let sx = stepX >> 1; sx < w; sx += stepX) {
        const fx = clamp(Math.round((originX + sx) * 0.5), 0, frostW - 1);
        const idx = 4 * (fy * frostW + fx);
        lumaSum += (0.299 * frostData[idx] + 0.587 * frostData[idx + 1] + 0.114 * frostData[idx + 2]) / 255;
        lumaCount++;
      }
    }
    const avgLuma = lumaCount ? lumaSum / lumaCount : 0.5;
    // Smoky neutral glass: ~0.56 over pure white (crisp text), ~0.44 over mid-tones, ~0.33 over dark.
    const baseTint = 0.29 + 0.27 * avgLuma;
    const tintR = 16;
    const tintG = 20;
    const tintB = 26;

    for (let y = 0; y < h; y++) {
      const dy = y - centerY;
      const qy = Math.abs(dy) - (centerY - radius);
      const cy = Math.max(qy, 0);
      // Soft contact shadow from the floating search pill directly above the top edge.
      const topShade = y < 28 ? 0.09 * Math.pow(1 - y / 28, 2) : 0;
      const rowTint = clamp(baseTint + topShade, 0.26, 0.64);
      const rowKeep = 1 - rowTint;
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
          // Fast interior path: smooth bilinear sample from frosted backdrop + adaptive smoky veil.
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

        // Meniscus bevel zone: blends smoothly into refracted glass with subtle dispersion & Fresnel rim.
        const edge = 1 - clamp(distance / rim, 0, 1);
        const curve = edge * edge;
        const bend = 8.5 * curve * edge;
        const disp = 1.2 * curve * edge;
        const nx = Math.sign(dx) * (corner ? cx / corner : Number(qx > qy));
        const ny = Math.sign(dy) * (corner ? cy / corner : Number(qy >= qx));

        const baseX = originX + x - dx * 0.008;
        const gx = baseX - nx * bend;
        const gy = baseY - ny * bend;

        // Frost sample at refracted position.
        const fR = sampleChannel(frostData, frostW, frostMaxX, frostMaxY, gx * 0.5, gy * 0.5, 0);
        const fG = sampleChannel(frostData, frostW, frostMaxX, frostMaxY, gx * 0.5, gy * 0.5, 1);
        const fB = sampleChannel(frostData, frostW, frostMaxX, frostMaxY, gx * 0.5, gy * 0.5, 2);

        // Sharp crystal sample with subtle prismatic dispersion along the outer meniscus.
        const sR = sampleChannel(sharpData, sharpW, sharpMaxX, sharpMaxY, baseX - nx * (bend - disp), baseY - ny * (bend - disp), 0);
        const sG = sampleChannel(sharpData, sharpW, sharpMaxX, sharpMaxY, gx, gy, 1);
        const sB = sampleChannel(sharpData, sharpW, sharpMaxX, sharpMaxY, baseX - nx * (bend + disp), baseY - ny * (bend + disp), 2);

        const sharpMix = Math.min(0.45, curve * edge * 0.55);
        let r = fR + (sR - fR) * sharpMix;
        let g = fG + (sG - fG) * sharpMix;
        let b = fB + (sB - fB) * sharpMix;

        // Keep the bevel tone seamless on uniform backgrounds while letting refracted colors pop.
        const bevelClear = curve * 0.03;
        const localTint = clamp(rowTint - bevelClear, 0.22, 0.64);
        const localKeep = 1 - localTint;
        r = r * localKeep + tintR * localTint;
        g = g * localKeep + tintG * localTint;
        b = b * localKeep + tintB * localTint;

        // Delicate inner glass thickness shadow right behind the luminous outer edge.
        if (distance > 1.2 && distance < 7.5) {
          const groove = Math.exp(-Math.pow((distance - 3.6) / 1.8, 2)) * 0.038;
          r *= 1 - groove;
          g *= 1 - groove;
          b *= 1 - groove;
        }

        // Razor-crisp 1px directional Fresnel specular rim: bright top/bottom lips + gleaming rounded corners.
        if (distance < 1.65) {
          const rimBand = smoothstep(1.65, 0.25, distance);
          const cornerGlow = Math.abs(nx * ny) * 0.34;
          const topGlow = Math.max(0, -ny) * 0.44;
          const botGlow = Math.max(0, ny) * 0.62;
          const sideGlow = Math.abs(nx) * 0.18;
          const spec = rimBand * Math.min(0.82, Math.max(topGlow, botGlow, sideGlow) + cornerGlow);
          r += (248 - r) * spec;
          g += (251 - g) * spec;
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
