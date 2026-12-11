export type ActorKind =
  | 'runner'
  | 'bicycle'
  | 'scooter'
  | 'trail-hiker'
  | 'motorcycle'
  | 'car'
  | 'chevron'
  | 'dot';

export const ACTOR_OPTIONS: Array<{
  value: ActorKind;
  label: string;
}> = [
  { value: 'runner', label: '3D Chibi Pelari + Ransel Sport (Gaya Peta 3D)' },
  { value: 'bicycle', label: '3D Chibi Pesepeda Helm Toska (Seperti Gambar)' },
  { value: 'scooter', label: '3D Chibi Skuter / Otoped Kota (Gaya Peta 3D)' },
  { value: 'trail-hiker', label: '3D Chibi Pendaki Trail & Carrier Gunung' },
  { value: 'motorcycle', label: '3D Chibi Motor Touring & Ransel' },
  { value: 'car', label: '3D Mobil Mini SUV Adventure' },
  { value: 'chevron', label: 'Panah Navigasi GPS 3D' },
  { value: 'dot', label: 'Titik Radar Minimalis' },
];

export interface ActorDrawOptions {
  turnRateRad?: number;
  slopeGradePct?: number;
  /** Ground-plane pitch foreshortening (e.g. 0.76 in 2.5D tilt, 0.88 in overview) */
  pitchSquash?: number;
}

interface DrawablePart {
  depth: number;
  draw: () => void;
}

function create3DProjector(
  theta: number,
  pitchSquash: number,
  s: number
) {
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);
  const vScale = 0.86;

  const project = (lx: number, ly: number, lz: number) => {
    const gx = (lx * cosT - ly * sinT) * s;
    const gy = (lx * sinT + ly * cosT) * pitchSquash * s;
    return {
      x: gx,
      y: gy - lz * vScale * s,
    };
  };

  const depthOf = (lx: number, ly: number, lz: number) =>
    (lx * sinT + ly * cosT) * 0.95 + lz * 0.64;

  return { project, depthOf, cosT, sinT, vScale };
}

function draw3DSphere(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  lightColor: string,
  midColor: string,
  darkColor: string,
  outlineColor = 'rgba(15, 23, 42, 0.55)',
  glossy = false
): void {
  const grad = ctx.createRadialGradient(
    cx - radius * 0.32,
    cy - radius * 0.35,
    radius * 0.12,
    cx,
    cy,
    radius
  );
  grad.addColorStop(0, lightColor);
  grad.addColorStop(0.58, midColor);
  grad.addColorStop(1, darkColor);

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  if (outlineColor) {
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = Math.max(1, radius * 0.11);
    ctx.stroke();
  }

  if (glossy) {
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.beginPath();
    ctx.ellipse(
      cx - radius * 0.34,
      cy - radius * 0.36,
      radius * 0.28,
      radius * 0.15,
      -0.55,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.restore();
  }
}

function draw3DCapsule(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  thickness: number,
  color: string,
  outlineColor = 'rgba(15, 23, 42, 0.45)'
): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (outlineColor) {
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = thickness + Math.max(1.4, thickness * 0.26);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = thickness;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

/**
 * Draws a true 3D volumetric wheel standing vertically on the ground along heading `theta`,
 * with dark rubber tire thickness, colored inner rim, and rotating spokes.
 */
function draw3DVerticalWheel(
  ctx: CanvasRenderingContext2D,
  project: (lx: number, ly: number, lz: number) => { x: number; y: number },
  cosT: number,
  sinT: number,
  pitchSquash: number,
  vScale: number,
  s: number,
  wheelLx: number,
  wheelLy: number,
  radius: number,
  tireWidth: number,
  rimColor: string,
  phaseRad: number
): void {
  const drawSlice = (
    lyOffset: number,
    r: number,
    stroke: string,
    lineW: number,
    fill?: string
  ) => {
    const center = project(wheelLx, wheelLy + lyOffset, radius);
    ctx.save();
    ctx.translate(center.x, center.y);
    // Local x-axis = forward ground vector; local y-axis = vertical up vector
    ctx.transform(
      cosT * s,
      sinT * pitchSquash * s,
      0,
      -vScale * s,
      0,
      0
    );
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.restore();
    // Stroke after restoring transform so lineWidth isn't distorted when wheel faces away
    ctx.save();
    ctx.translate(center.x, center.y);
    ctx.beginPath();
    const steps = 20;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const px = Math.cos(a) * r * cosT * s;
      const py =
        Math.cos(a) * r * sinT * pitchSquash * s -
        Math.sin(a) * r * vScale * s;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineW * s;
    ctx.stroke();
    ctx.restore();
  };

  // Order slices from far side of tire to near side of tire
  const sideSign = cosT >= 0 ? 1 : -1;
  const offsets = [
    -sideSign * tireWidth * 0.5,
    0,
    sideSign * tireWidth * 0.5,
  ];

  // Outer rubber tire back & mid
  drawSlice(offsets[0], radius, '#0F172A', 2.4, 'rgba(15, 23, 42, 0.25)');
  drawSlice(offsets[1], radius, '#1E293B', 2.6);

  // Colored inner rim (e.g. bright teal like Image 2)
  drawSlice(offsets[2] * 0.6, radius * 0.72, rimColor, 1.8);

  // Rotating spokes
  for (let sp = 0; sp < 3; sp++) {
    const ang = -phaseRad * 1.6 + (sp * Math.PI) / 3;
    const p1 = project(
      wheelLx - Math.cos(ang) * radius * 0.68,
      wheelLy,
      radius - Math.sin(ang) * radius * 0.68
    );
    const p2 = project(
      wheelLx + Math.cos(ang) * radius * 0.68,
      wheelLy,
      radius + Math.sin(ang) * radius * 0.68
    );
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)';
    ctx.lineWidth = 1.0 * s;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
  }

  // Near tire sidewall edge
  drawSlice(offsets[2], radius, '#0F172A', 2.4);
}

function drawChibiBackpack(
  ctx: CanvasRenderingContext2D,
  p: { x: number; y: number },
  s: number,
  bagW: number,
  bagH: number,
  bagColor: string,
  badgeColor: string
): void {
  ctx.fillStyle = bagColor;
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.4 * s;
  ctx.beginPath();
  ctx.roundRect(
    p.x - (bagW * s) / 2,
    p.y - (bagH * s) / 2,
    bagW * s,
    bagH * s,
    3.6 * s
  );
  ctx.fill();
  ctx.stroke();

  // Cute contrasting pocket / emblem badge on the backpack (like the blue emblem in Image 2!)
  ctx.fillStyle = badgeColor;
  ctx.beginPath();
  ctx.roundRect(
    p.x - bagW * 0.24 * s,
    p.y - bagH * 0.12 * s,
    bagW * 0.48 * s,
    bagH * 0.4 * s,
    1.8 * s
  );
  ctx.fill();
}

function drawChibiSneaker(
  ctx: CanvasRenderingContext2D,
  footPt: { x: number; y: number },
  toePt: { x: number; y: number },
  s: number,
  shoeColor: string
): void {
  // White cushioned sole
  draw3DCapsule(
    ctx,
    footPt.x,
    footPt.y + 1.1 * s,
    toePt.x,
    toePt.y + 1.1 * s,
    4.6 * s,
    '#FFFFFF',
    '#0F172A'
  );
  // Colored sneaker upper
  draw3DCapsule(
    ctx,
    footPt.x,
    footPt.y,
    toePt.x,
    toePt.y,
    3.6 * s,
    shoeColor,
    'rgba(15, 23, 42, 0.35)'
  );
}

/**
 * Renders a 360-degree 2.5D / 3D Chibi character or vehicle on the map at `(x, y)`
 * moving in on-screen ground direction `headingRad`.
 */
export function drawMovingActor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  headingRad: number,
  phaseRad: number,
  actor: ActorKind,
  scaleFactor = 1.35,
  opts: ActorDrawOptions = {}
): void {
  const pitchSquash = opts.pitchSquash ?? 0.78;
  ctx.save();
  ctx.translate(x, y);

  // 1. Minimalist radar dot
  if (actor === 'dot') {
    const r = 9.5 * scaleFactor;
    ctx.fillStyle = 'rgba(14, 165, 233, 0.25)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0284C7';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.8 * scaleFactor;
    ctx.stroke();
    ctx.restore();
    return;
  }

  // 2. 3D GPS Navigation Chevron
  if (actor === 'chevron') {
    const s = scaleFactor * 1.3;
    // Ground circular disc shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 3 * s, 17 * s, 17 * s * pitchSquash, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.scale(1, pitchSquash);
    ctx.rotate(headingRad);

    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.2 * s;
    ctx.beginPath();
    ctx.arc(0, 0, 16 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0284C7';
    ctx.beginPath();
    ctx.moveTo(11 * s, 0);
    ctx.lineTo(-8 * s, -8.5 * s);
    ctx.lineTo(-3.8 * s, 0);
    ctx.lineTo(-8 * s, 8.5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();
    return;
  }

  const s = scaleFactor * 1.26;
  const lean = Math.max(-0.22, Math.min(0.22, (opts.turnRateRad ?? 0) * 0.6));
  const { project, depthOf, cosT, sinT, vScale } = create3DProjector(
    headingRad,
    pitchSquash,
    s
  );

  // ==================== 3. 3D MINI ADVENTURE SUV / CAR ====================
  if (actor === 'car') {
    // Rotated oval drop shadow on street
    ctx.save();
    ctx.scale(1, pitchSquash);
    ctx.rotate(headingRad);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.36)';
    ctx.beginPath();
    ctx.ellipse(-1 * s, 2 * s, 22 * s, 13.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const parts: DrawablePart[] = [];
    const wheelCoords = [
      { lx: -10.5, ly: -8.8 },
      { lx: -10.5, ly: 8.8 },
      { lx: 10.5, ly: -8.8 },
      { lx: 10.5, ly: 8.8 },
    ];
    for (const wc of wheelCoords) {
      parts.push({
        depth: depthOf(wc.lx, wc.ly, 4.2),
        draw: () =>
          draw3DVerticalWheel(
            ctx,
            project,
            cosT,
            sinT,
            pitchSquash,
            vScale,
            s,
            wc.lx,
            wc.ly,
            4.3,
            2.6,
            '#38BDF8',
            phaseRad
          ),
      });
    }

    // Layered 3D rounded SUV lower chassis & upper glass cabin
    for (let sliceZ = 4; sliceZ <= 11; sliceZ += 2.3) {
      const isTopHood = sliceZ > 9;
      parts.push({
        depth: depthOf(0, 0, sliceZ),
        draw: () => {
          const corners = [
            project(-16, -8.4, sliceZ),
            project(16, -8.4, sliceZ),
            project(16, 8.4, sliceZ),
            project(-16, 8.4, sliceZ),
          ];
          ctx.fillStyle = isTopHood ? '#38BDF8' : '#0284C7';
          ctx.strokeStyle = '#0F172A';
          ctx.lineWidth = 1.4 * s;
          ctx.beginPath();
          ctx.moveTo(corners[0].x, corners[0].y);
          corners.slice(1).forEach((c) => ctx.lineTo(c.x, c.y));
          ctx.closePath();
          ctx.fill();
          if (sliceZ === 4 || isTopHood) ctx.stroke();
        },
      });
    }

    // Cabin + Roof
    for (let cabZ = 12.5; cabZ <= 18.5; cabZ += 2) {
      const isRoof = cabZ >= 18;
      parts.push({
        depth: depthOf(-1.5, 0, cabZ),
        draw: () => {
          const inset = isRoof ? 0.86 : 0.94;
          const corners = [
            project(-10.5 * inset, -7.0 * inset, cabZ),
            project(7.5 * inset, -7.0 * inset, cabZ),
            project(7.5 * inset, 7.0 * inset, cabZ),
            project(-10.5 * inset, 7.0 * inset, cabZ),
          ];
          ctx.fillStyle = isRoof ? '#F8FAFC' : '#1E293B';
          ctx.strokeStyle = '#0F172A';
          ctx.lineWidth = 1.3 * s;
          ctx.beginPath();
          ctx.moveTo(corners[0].x, corners[0].y);
          corners.slice(1).forEach((c) => ctx.lineTo(c.x, c.y));
          ctx.closePath();
          ctx.fill();
          if (isRoof) ctx.stroke();
        },
      });
    }

    // Headlights & Taillights
    for (const side of [-5.2, 5.2]) {
      parts.push({
        depth: depthOf(16.4, side, 7.5),
        draw: () => {
          const hl = project(16.4, side, 7.5);
          draw3DSphere(ctx, hl.x, hl.y, 2.2 * s, '#FFFFFF', '#FEF08A', '#EAB308', '#0F172A');
        },
      });
      parts.push({
        depth: depthOf(-16.4, side, 7.8),
        draw: () => {
          const tl = project(-16.4, side, 7.8);
          draw3DSphere(ctx, tl.x, tl.y, 2.1 * s, '#FDA4AF', '#F43F5E', '#9F1239', '#0F172A');
        },
      });
    }

    parts.sort((a, b) => a.depth - b.depth).forEach((p) => p.draw());
    ctx.restore();
    return;
  }

  // ==================== 4. 3D CHIBI CYCLIST (EXACT MATCH TO IMAGE 2!) ====================
  if (actor === 'bicycle') {
    // Large dark semi-transparent oval drop shadow stretched under bicycle (just like Image 2!)
    ctx.save();
    ctx.scale(1, pitchSquash);
    ctx.rotate(headingRad);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.36)';
    ctx.beginPath();
    ctx.ellipse(0, 2.5 * s, 21.5 * s, 11.8 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const parts: DrawablePart[] = [];
    const bob = Math.sin(phaseRad * 2) * 0.7;

    // Rear & Front 3D Wheels (Dark tires + Bright Teal rims!)
    parts.push({
      depth: depthOf(-11.2, 0, 6.4),
      draw: () =>
        draw3DVerticalWheel(
          ctx,
          project,
          cosT,
          sinT,
          pitchSquash,
          vScale,
          s,
          -11.2,
          0,
          6.5,
          2.5,
          '#14B8A6',
          phaseRad
        ),
    });

    parts.push({
      depth: depthOf(11.6, 0, 6.4),
      draw: () =>
        draw3DVerticalWheel(
          ctx,
          project,
          cosT,
          sinT,
          pitchSquash,
          vScale,
          s,
          11.6,
          0,
          6.5,
          2.5,
          '#14B8A6',
          phaseRad
        ),
    });

    // Teal 3D Bicycle Frame
    parts.push({
      depth: depthOf(0, 0, 11),
      draw: () => {
        const rearAxle = project(-11.2, 0, 6.5);
        const crank = project(-1.2, 0, 6.8);
        const seatTop = project(-4.8, 0, 15.5);
        const headTube = project(7.6, 0, 16.5);
        const frontAxle = project(11.6, 0, 6.5);

        draw3DCapsule(ctx, rearAxle.x, rearAxle.y, crank.x, crank.y, 2.5 * s, '#14B8A6', '#0F172A');
        draw3DCapsule(ctx, rearAxle.x, rearAxle.y, seatTop.x, seatTop.y, 2.2 * s, '#0D9488', '#0F172A');
        draw3DCapsule(ctx, crank.x, crank.y, seatTop.x, seatTop.y, 2.6 * s, '#14B8A6', '#0F172A');
        draw3DCapsule(ctx, crank.x, crank.y, headTube.x, headTube.y - 1.5 * s, 2.8 * s, '#2DD4BF', '#0F172A');
        draw3DCapsule(ctx, seatTop.x, seatTop.y - 1 * s, headTube.x, headTube.y - 2 * s, 2.3 * s, '#14B8A6', '#0F172A');
        draw3DCapsule(ctx, frontAxle.x, frontAxle.y, headTube.x, headTube.y, 2.5 * s, '#2DD4BF', '#0F172A');

        // Saddle
        const sBack = project(-6.8, 0, 16.2);
        const sFront = project(-2.8, 0, 16.2);
        draw3DCapsule(ctx, sBack.x, sBack.y, sFront.x, sFront.y, 3.2 * s, '#1E293B', '#0F172A');
      },
    });

    // Wide 3D Handlebars
    parts.push({
      depth: depthOf(8.2, 0, 18.2),
      draw: () => {
        const stem = project(7.6, 0, 16.5);
        const barCenter = project(8.0, 0, 19.0);
        const barL = project(7.4, -7.8, 19.2);
        const barR = project(7.4, 7.8, 19.2);
        draw3DCapsule(ctx, stem.x, stem.y, barCenter.x, barCenter.y, 2.4 * s, '#CBD5E1', '#0F172A');
        draw3DCapsule(ctx, barL.x, barL.y, barR.x, barR.y, 2.5 * s, '#E2E8F0', '#0F172A');
        // Dark rubber grips
        const gripL = project(7.2, -5.8, 19.2);
        const gripR = project(7.2, 5.8, 19.2);
        draw3DCapsule(ctx, barL.x, barL.y, gripL.x, gripL.y, 3.1 * s, '#0F172A', '');
        draw3DCapsule(ctx, barR.x, barR.y, gripR.x, gripR.y, 3.1 * s, '#0F172A', '');
      },
    });

    // Left & Right Chibi Pedaling Legs + Blue/White Sneakers
    for (const side of [-1, 1] as const) {
      const pAngle = side === -1 ? phaseRad + Math.PI : phaseRad;
      const footLx = -1.0 + Math.cos(pAngle) * 3.4;
      const footLz = 6.8 + Math.sin(pAngle) * 3.4;
      const footLy = side * 4.2;
      const hipLx = -4.2;
      const hipLy = side * 3.5;
      const hipLz = 17.5 + bob;
      const kneeLx = (hipLx + footLx) * 0.5 + 2.4;
      const kneeLy = side * 4.4;
      const kneeLz = (hipLz + footLz) * 0.5 + 1.8;

      parts.push({
        depth: depthOf(kneeLx, footLy, kneeLz),
        draw: () => {
          const hipPt = project(hipLx, hipLy, hipLz);
          const kneePt = project(kneeLx, kneeLy, kneeLz);
          const footPt = project(footLx, footLy, footLz);
          const toePt = project(footLx + 2.6, footLy, footLz - 0.3);

          // Dark shorts thigh + skin calf
          draw3DCapsule(ctx, hipPt.x, hipPt.y, kneePt.x, kneePt.y, 4.4 * s, '#1E293B', '#0F172A');
          draw3DCapsule(ctx, kneePt.x, kneePt.y, footPt.x, footPt.y, 3.6 * s, '#FDE68A', '#0F172A');
          drawChibiSneaker(ctx, footPt, toePt, s * 0.92, '#0284C7');
        },
      });
    }

    // Left & Right Arms reaching to Handlebars
    for (const side of [-1, 1] as const) {
      const shLx = 0.8;
      const shLy = side * 5.4;
      const shLz = 23.2 + bob;
      const handLx = 7.3;
      const handLy = side * 6.4;
      const handLz = 19.2;

      parts.push({
        depth: depthOf((shLx + handLx) * 0.5, shLy, (shLz + handLz) * 0.5),
        draw: () => {
          const shPt = project(shLx, shLy, shLz);
          const elPt = project(4.0, side * 6.2, 21.0 + bob * 0.5);
          const haPt = project(handLx, handLy, handLz);
          // Pink short sleeve + warm chibi forearm
          draw3DCapsule(ctx, shPt.x, shPt.y, elPt.x, elPt.y, 4.2 * s, '#FB7185', '#0F172A');
          draw3DCapsule(ctx, elPt.x, elPt.y, haPt.x, haPt.y, 3.3 * s, '#FDE68A', '#0F172A');
        },
      });
    }

    // Coral-Pink Sport Jersey Torso (matching Image 2!)
    parts.push({
      depth: depthOf(-1.6, 0, 20.8 + bob),
      draw: () => {
        const waist = project(-3.4, 0, 17.8 + bob);
        const chest = project(0.2, lean * 3, 23.5 + bob);
        draw3DCapsule(ctx, waist.x, waist.y, chest.x, chest.y, 10.6 * s, '#F43F5E', '#0F172A');
        draw3DSphere(ctx, chest.x, chest.y, 5.4 * s, '#FDA4AF', '#F43F5E', '#BE123C', '');
      },
    });

    // Cute Dark Backpack with Sky-Blue Emblem on Cyclist's Back (exact signature detail in Image 2!)
    parts.push({
      depth: depthOf(-5.6, 0, 21.6 + bob),
      draw: () => {
        const bagPt = project(-5.2, lean * 2, 21.6 + bob);
        drawChibiBackpack(ctx, bagPt, s, 9.2, 10.2, '#1E293B', '#38BDF8');
      },
    });

    // Chibi Head + Dark Hair Nape + Oversized Glossy Round Teal Helmet (exact signature detail in Image 2!)
    parts.push({
      depth: depthOf(0.8, 0, 32.5 + bob),
      draw: () => {
        const headCenter = project(0.6, lean * 4, 29.8 + bob);
        const helmetCenter = project(0.5, lean * 4, 32.2 + bob);

        // Warm skin face/cheeks + dark hair rim underneath helmet
        draw3DSphere(
          ctx,
          headCenter.x,
          headCenter.y,
          7.6 * s,
          '#FEF3C7',
          '#FDE68A',
          '#D97706',
          '#0F172A'
        );

        // Dark hair fringe/nape around lower helmet edge
        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.arc(headCenter.x, headCenter.y - 0.6 * s, 8.1 * s, 0, Math.PI * 2);
        ctx.fill();

        // Big Round Glossy 3D Teal Helmet (#5EEAD4 -> #0D9488 -> #115E59)
        draw3DSphere(
          ctx,
          helmetCenter.x,
          helmetCenter.y,
          10.2 * s,
          '#5EEAD4',
          '#0D9488',
          '#134E4A',
          '#0F172A',
          true
        );
      },
    });

    parts.sort((a, b) => a.depth - b.depth).forEach((p) => p.draw());
    ctx.restore();
    return;
  }

  // ==================== 5. 3D CHIBI URBAN SCOOTER / OTOPED (MATCHING IMAGE 1 HANDLEBAR + BASE PAD!) ====================
  if (actor === 'scooter') {
    // Circular dual-ring base pad + shadow on street (matching Image 1!)
    ctx.save();
    ctx.scale(1, pitchSquash);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.beginPath();
    ctx.arc(0, 2 * s, 14.8 * s, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(20, 184, 166, 0.28)';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.0 * s;
    ctx.beginPath();
    ctx.arc(0, 0, 12.6 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    const parts: DrawablePart[] = [];
    const bob = Math.abs(Math.sin(phaseRad)) * 0.8;

    // Scooter deck & wheels
    parts.push({
      depth: depthOf(0, 0, 3.2),
      draw: () => {
        const deckBack = project(-8.5, 0, 3.2);
        const deckFront = project(9.5, 0, 3.2);
        draw3DCapsule(ctx, deckBack.x, deckBack.y, deckFront.x, deckFront.y, 5.2 * s, '#334155', '#0F172A');
      },
    });

    // Front vertical steering column + T-handlebar ahead of character (visible ahead of head just like Image 1!)
    parts.push({
      depth: depthOf(9.5, 0, 15),
      draw: () => {
        const forkBase = project(9.2, 0, 3.5);
        const barTop = project(9.8, 0, 23.5);
        const barL = project(9.8, -7.2, 23.5);
        const barR = project(9.8, 7.2, 23.5);
        draw3DCapsule(ctx, forkBase.x, forkBase.y, barTop.x, barTop.y, 2.3 * s, '#0F766E', '#0F172A');
        draw3DCapsule(ctx, barL.x, barL.y, barR.x, barR.y, 2.6 * s, '#134E4A', '#0F172A');
      },
    });

    // Chibi Feet on Deck
    for (const side of [-1, 1] as const) {
      parts.push({
        depth: depthOf(-1, side * 3.0, 5),
        draw: () => {
          const hip = project(-1, side * 3.0, 13.5 + bob);
          const foot = project(-1 + side * 1.2, side * 3.0, 4.2);
          const toe = project(1.8 + side * 1.2, side * 3.0, 4.0);
          draw3DCapsule(ctx, hip.x, hip.y, foot.x, foot.y, 4.0 * s, '#1E293B', '#0F172A');
          drawChibiSneaker(ctx, foot, toe, s * 0.88, '#06B6D4');
        },
      });
    }

    // Arms holding T-bar
    for (const side of [-1, 1] as const) {
      parts.push({
        depth: depthOf(4.2, side * 5.2, 21 + bob),
        draw: () => {
          const sh = project(0, side * 5.0, 21.5 + bob);
          const ha = project(9.5, side * 6.0, 23.5);
          draw3DCapsule(ctx, sh.x, sh.y, ha.x, ha.y, 3.6 * s, '#F43F5E', '#0F172A');
        },
      });
    }

    // Torso & Backpack
    parts.push({
      depth: depthOf(-0.5, 0, 18.5 + bob),
      draw: () => {
        const wPt = project(-1, 0, 14.0 + bob);
        const cPt = project(0, 0, 22.0 + bob);
        draw3DCapsule(ctx, wPt.x, wPt.y, cPt.x, cPt.y, 9.8 * s, '#1E293B', '#0F172A');
      },
    });

    parts.push({
      depth: depthOf(-4.8, 0, 19.2 + bob),
      draw: () => {
        const bag = project(-4.6, 0, 19.2 + bob);
        drawChibiBackpack(ctx, bag, s, 8.2, 9.0, '#0F172A', '#22D3EE');
      },
    });

    // Glossy Dark Hair / Helmet Chibi Head with Cyan Rim (like Image 1!)
    parts.push({
      depth: depthOf(0, 0, 30.5 + bob),
      draw: () => {
        const hc = project(0.2, 0, 29.8 + bob);
        draw3DSphere(ctx, hc.x, hc.y, 9.2 * s, '#334155', '#0F172A', '#020617', '#38BDF8', true);
      },
    });

    parts.sort((a, b) => a.depth - b.depth).forEach((p) => p.draw());
    ctx.restore();
    return;
  }

  // ==================== 6. 3D CHIBI MOTORCYCLE / TOURING SCOOTER ====================
  if (actor === 'motorcycle') {
    ctx.save();
    ctx.scale(1, pitchSquash);
    ctx.rotate(headingRad);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.38)';
    ctx.beginPath();
    ctx.ellipse(0, 2.5 * s, 22 * s, 12.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const parts: DrawablePart[] = [];
    const vib = Math.sin(phaseRad * 4) * 0.35;

    parts.push({
      depth: depthOf(-11, 0, 6),
      draw: () =>
        draw3DVerticalWheel(ctx, project, cosT, sinT, pitchSquash, vScale, s, -11, 0, 6.2, 3.4, '#F59E0B', phaseRad),
    });
    parts.push({
      depth: depthOf(11.5, 0, 6),
      draw: () =>
        draw3DVerticalWheel(ctx, project, cosT, sinT, pitchSquash, vScale, s, 11.5, 0, 6.2, 3.4, '#F59E0B', phaseRad),
    });

    // Sculpted Motorbike Body
    parts.push({
      depth: depthOf(0, 0, 11 + vib),
      draw: () => {
        const rear = project(-10.5, 0, 12 + vib);
        const mid = project(0, 0, 10.5 + vib);
        const front = project(9.5, 0, 15.5 + vib);
        draw3DCapsule(ctx, rear.x, rear.y, mid.x, mid.y, 9.2 * s, '#0284C7', '#0F172A');
        draw3DCapsule(ctx, mid.x, mid.y, front.x, front.y, 8.4 * s, '#38BDF8', '#0F172A');

        // Glowing tail light & headlight
        const tail = project(-12.5, 0, 12.2 + vib);
        draw3DSphere(ctx, tail.x, tail.y, 2.2 * s, '#FDA4AF', '#F43F5E', '#9F1239', '#0F172A');
        const headL = project(11.5, 0, 16.5 + vib);
        draw3DSphere(ctx, headL.x, headL.y, 2.6 * s, '#FFFFFF', '#FEF08A', '#CA8A04', '#0F172A');
      },
    });

    // Handlebars
    parts.push({
      depth: depthOf(7.8, 0, 19.2 + vib),
      draw: () => {
        const bL = project(7.2, -8.2, 19.2 + vib);
        const bR = project(7.2, 8.2, 19.2 + vib);
        draw3DCapsule(ctx, bL.x, bL.y, bR.x, bR.y, 2.6 * s, '#E2E8F0', '#0F172A');
      },
    });

    // Rider Torso, Arms, Backpack & Glossy Helmet
    for (const side of [-1, 1] as const) {
      parts.push({
        depth: depthOf(3.5, side * 5.8, 21 + vib),
        draw: () => {
          const sh = project(-0.5, side * 5.4, 23 + vib);
          const ha = project(7.2, side * 6.8, 19.2 + vib);
          draw3DCapsule(ctx, sh.x, sh.y, ha.x, ha.y, 3.8 * s, '#1E293B', '#0F172A');
        },
      });
    }

    parts.push({
      depth: depthOf(-2, 0, 20.5 + vib),
      draw: () => {
        const wPt = project(-3, 0, 16 + vib);
        const cPt = project(-0.5, lean * 3, 23.5 + vib);
        draw3DCapsule(ctx, wPt.x, wPt.y, cPt.x, cPt.y, 10.4 * s, '#F97316', '#0F172A');
      },
    });

    parts.push({
      depth: depthOf(-6.2, 0, 21.5 + vib),
      draw: () => {
        const bag = project(-5.8, lean * 2, 21.5 + vib);
        drawChibiBackpack(ctx, bag, s, 9.0, 9.6, '#0F172A', '#FACC15');
      },
    });

    parts.push({
      depth: depthOf(0, 0, 32.5 + vib),
      draw: () => {
        const hc = project(0, lean * 4, 32.0 + vib);
        draw3DSphere(ctx, hc.x, hc.y, 10.2 * s, '#FDE047', '#EAB308', '#A16207', '#0F172A', true);
      },
    });

    parts.sort((a, b) => a.depth - b.depth).forEach((p) => p.draw());
    ctx.restore();
    return;
  }

  // ==================== 7. 3D CHIBI RUNNER & TRAIL HIKER (MATCHING IMAGE 1!) ====================
  const isTrail = actor === 'trail-hiker';
  const bounce = Math.abs(Math.sin(phaseRad)) * 2.6;

  // Circular Dual-Ring Base Pad + Dynamic Shadow underneath Character (exact visual cue from Image 1!)
  ctx.save();
  ctx.scale(1, pitchSquash);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
  ctx.beginPath();
  ctx.arc(0, 2.2 * s, 14.5 * s, 0, Math.PI * 2);
  ctx.fill();

  const padScale = 1 - (bounce / 2.6) * 0.08;
  ctx.fillStyle = isTrail
    ? 'rgba(16, 185, 129, 0.28)'
    : 'rgba(13, 148, 136, 0.3)';
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2.2 * s;
  ctx.beginPath();
  ctx.arc(0, 0, 12.2 * s * padScale, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#0F766E';
  ctx.lineWidth = 1.2 * s;
  ctx.beginPath();
  ctx.arc(0, 0, 9.2 * s * padScale, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const parts: DrawablePart[] = [];

  // Left & Right Pumping 3D Chibi Legs + Cyan/White Running Shoes (matching cyan shoes in Image 1!)
  for (const side of [-1, 1] as const) {
    const legPhase = side === -1 ? phaseRad : phaseRad + Math.PI;
    const stride = Math.sin(legPhase); // -1 back, +1 forward
    const lift = Math.max(0, Math.cos(legPhase)) * 3.8;

    const hipLx = 0;
    const hipLy = side * 3.4;
    const hipLz = 12.5 + bounce;

    const footLx = stride * 5.6;
    const footLy = side * 3.6;
    const footLz = 2.2 + lift;

    parts.push({
      depth: depthOf(footLx * 0.6, footLy, (hipLz + footLz) * 0.5),
      draw: () => {
        const hipPt = project(hipLx, hipLy, hipLz);
        const footPt = project(footLx, footLy, footLz);
        const toePt = project(footLx + 2.8, footLy, footLz - 0.2);

        draw3DCapsule(
          ctx,
          hipPt.x,
          hipPt.y,
          footPt.x,
          footPt.y,
          4.4 * s,
          '#1E293B',
          '#0F172A'
        );
        drawChibiSneaker(
          ctx,
          footPt,
          toePt,
          s * 0.94,
          isTrail ? '#10B981' : '#22D3EE'
        );
      },
    });
  }

  // Swinging 3D Chibi Arms (opposite phase to legs, plus trekking poles for trail-hiker!)
  for (const side of [-1, 1] as const) {
    const armPhase = side === -1 ? phaseRad + Math.PI : phaseRad;
    const swing = Math.sin(armPhase);

    const shLx = 0.4;
    const shLy = side * 5.6;
    const shLz = 20.5 + bounce;

    const handLx = swing * 5.5 + 1.2;
    const handLy = side * 6.6;
    const handLz = 15.2 + bounce + Math.abs(swing) * 1.4;

    parts.push({
      depth: depthOf((shLx + handLx) * 0.5, handLy, (shLz + handLz) * 0.5),
      draw: () => {
        const shPt = project(shLx, shLy, shLz);
        const haPt = project(handLx, handLy, handLz);

        if (isTrail) {
          const poleTop = project(handLx + 0.6, handLy, handLz + 2.5);
          const poleTip = project(handLx + 1.8, handLy, 1.2);
          draw3DCapsule(ctx, poleTop.x, poleTop.y, poleTip.x, poleTip.y, 1.6 * s, '#E2E8F0', '#0F172A');
        }

        // Crimson/Coral sporty sleeve + warm hand sphere (matching Image 1!)
        draw3DCapsule(
          ctx,
          shPt.x,
          shPt.y,
          haPt.x,
          haPt.y,
          4.0 * s,
          isTrail ? '#14B8A6' : '#F43F5E',
          '#0F172A'
        );
        draw3DSphere(
          ctx,
          haPt.x,
          haPt.y,
          2.1 * s,
          '#FEF3C7',
          '#FDE68A',
          '#D97706',
          '#0F172A'
        );
      },
    });
  }

  // Athletic Chibi Torso
  parts.push({
    depth: depthOf(0, 0, 17.5 + bounce),
    draw: () => {
      const waist = project(-0.4, 0, 13.0 + bounce);
      const chest = project(0.6, lean * 2.5, 21.2 + bounce);
      draw3DCapsule(
        ctx,
        waist.x,
        waist.y,
        chest.x,
        chest.y,
        10.2 * s,
        isTrail ? '#0D9488' : '#F43F5E',
        '#0F172A'
      );
    },
  });

  // Sport Hydration Pack / Mountain Carrier Backpack on Back
  parts.push({
    depth: depthOf(-4.8, 0, 18.5 + bounce),
    draw: () => {
      const bag = project(-4.4, lean * 2, 18.6 + bounce);
      if (isTrail) {
        drawChibiBackpack(ctx, bag, s, 10.2, 12.2, '#1E293B', '#34D399');
        // Top sleeping roll on mountain carrier
        const rollL = project(-4.6, -4.2, 24.5 + bounce);
        const rollR = project(-4.6, 4.2, 24.5 + bounce);
        draw3DCapsule(ctx, rollL.x, rollL.y, rollR.x, rollR.y, 3.4 * s, '#FACC15', '#0F172A');
      } else {
        drawChibiBackpack(ctx, bag, s, 8.2, 9.2, '#1E293B', '#38BDF8');
      }
    },
  });

  // Oversized Glossy 3D Chibi Head / Hair / Adventure Helmet
  parts.push({
    depth: depthOf(0.5, 0, 30.2 + bounce),
    draw: () => {
      const facePt = project(1.2, lean * 3.5, 28.4 + bounce);
      const crownPt = project(0.4, lean * 3.5, 30.2 + bounce);

      // Warm chibi face sphere (visible when running toward camera!)
      draw3DSphere(
        ctx,
        facePt.x,
        facePt.y,
        7.8 * s,
        '#FEF3C7',
        '#FDE68A',
        '#D97706',
        '#0F172A'
      );

      if (isTrail) {
        // Glossy Emerald-Teal Adventure Helmet / Cap
        draw3DSphere(
          ctx,
          crownPt.x,
          crownPt.y,
          9.8 * s,
          '#6EE7B7',
          '#059669',
          '#064E3B',
          '#0F172A',
          true
        );
      } else {
        // Glossy Dark Navy Chibi Hair / Sport Headgear with Cyan Sport Headband Rim (exact match to Image 1!)
        draw3DSphere(
          ctx,
          crownPt.x,
          crownPt.y,
          9.6 * s,
          '#334155',
          '#0F172A',
          '#020617',
          '#38BDF8',
          true
        );
      }
    },
  });

  parts.sort((a, b) => a.depth - b.depth).forEach((p) => p.draw());
  ctx.restore();
}
