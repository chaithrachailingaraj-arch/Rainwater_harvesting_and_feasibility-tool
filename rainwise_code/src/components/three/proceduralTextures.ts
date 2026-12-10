import * as THREE from 'three';
import type { RoofMaterialKey } from '../../lib/rainwiseMath';

export function createRoofBumpTexture(material: RoofMaterialKey, maxAnisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);

    if (material === 'metal_sheet') {
      // Standing-seam vertical ribs
      for (let x = 0; x < 256; x += 24) {
        const grad = ctx.createLinearGradient(x, 0, x + 24, 0);
        grad.addColorStop(0, '#444444');
        grad.addColorStop(0.15, '#e5e5e5');
        grad.addColorStop(0.3, '#808080');
        grad.addColorStop(1, '#7a7a7a');
        ctx.fillStyle = grad;
        ctx.fillRect(x, 0, 24, 256);
      }
    } else if (material === 'clay_tile') {
      // Scalloped terracotta tile rows
      for (let y = 0; y < 256; y += 32) {
        for (let x = 0; x < 256; x += 32) {
          const grad = ctx.createLinearGradient(x, y, x + 32, y);
          grad.addColorStop(0, '#484848');
          grad.addColorStop(0.5, '#dcdcdc');
          grad.addColorStop(1, '#484848');
          ctx.fillStyle = grad;
          ctx.fillRect(x, y, 30, 29);
        }
      }
    } else if (material === 'slate' || material === 'asphalt_shingle') {
      const offsetShift = material === 'slate' ? 32 : 24;
      for (let row = 0; row < 8; row++) {
        const y = row * 32;
        const shift = (row % 2) * (offsetShift / 2);
        for (let x = -offsetShift; x < 256; x += offsetShift) {
          const tone = 110 + ((row * 17 + x * 7) % 40);
          ctx.fillStyle = `rgb(${tone},${tone},${tone})`;
          ctx.fillRect(x + shift, y, offsetShift - 2, 30);
        }
      }
    } else {
      // Concrete aggregate / green roof organic speckle
      for (let i = 0; i < 1800; i++) {
        const rx = (i * 73) % 256;
        const ry = (i * 139) % 256;
        const v = 90 + (i % 80);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(rx, ry, 2, 2);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
    grad.addColorStop(0, 'rgba(2, 6, 23, 0.42)');
    grad.addColorStop(0.55, 'rgba(2, 6, 23, 0.18)');
    grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createCourtyardGridTexture(
  maxAnisotropy = 4,
  fillColor = '#E2E8F0',
  gridColor = 'rgba(15, 23, 42, 0.12)',
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = fillColor;
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;
    for (let i = 0; i <= 256; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}
