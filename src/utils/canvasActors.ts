export type ActorKind =
  | 'runner'
  | 'trail-hiker'
  | 'bicycle'
  | 'motorcycle'
  | 'car'
  | 'chevron'
  | 'dot';

export const ACTOR_OPTIONS: Array<{
  value: ActorKind;
  label: string;
}> = [
  { value: 'runner', label: 'Pelari Realistis (Animasi Langkah Penuh)' },
  { value: 'trail-hiker', label: 'Pelari Trail / Pendaki (Carrier & Pole)' },
  { value: 'bicycle', label: 'Pesepeda Realistis (Kayuhan & Roda Aktif)' },
  { value: 'motorcycle', label: 'Motor Touring (Suspensi & Sorot Lampu)' },
  { value: 'car', label: 'Mobil / 4WD Rally (Belok Roda & Lampu)' },
  { value: 'chevron', label: 'Panah Navigasi GPS' },
  { value: 'dot', label: 'Titik Radar Minimalis' },
];

/**
 * 2-Link Inverse Kinematics solver (e.g. Hip -> Knee -> Foot/Pedal)
 * Returns elbow/knee joint coordinate bending in `bendDir` (+1 or -1).
 */
function solveTwoBoneIk(
  x0: number,
  y0: number,
  x2: number,
  y2: number,
  len1: number,
  len2: number,
  bendDir: 1 | -1
): { jx: number; jy: number } {
  const dx = x2 - x0;
  const dy = y2 - y0;
  const distRaw = Math.hypot(dx, dy);
  const maxReach = (len1 + len2) * 0.995;
  const minReach = Math.abs(len1 - len2) + 0.01;
  const d = Math.max(minReach, Math.min(maxReach, distRaw));

  const cosA = (len1 * len1 + d * d - len2 * len2) / (2 * len1 * d);
  const clampedCos = Math.max(-1, Math.min(1, cosA));
  const angleBase = Math.atan2(dy, dx);
  const angleOffset = Math.acos(clampedCos) * bendDir;
  const jointAngle = angleBase + angleOffset;

  return {
    jx: x0 + Math.cos(jointAngle) * len1,
    jy: y0 + Math.sin(jointAngle) * len1,
  };
}

/**
 * Draws a tapered, rounded anatomical limb segment (thigh, calf, upper arm, forearm)
 */
function drawTaperedLimb(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  r1: number,
  r2: number,
  fill: string
): void {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const perp = angle + Math.PI / 2;
  const c = Math.cos(perp);
  const s = Math.sin(perp);

  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(x1 + c * r1, y1 + s * r1);
  ctx.lineTo(x2 + c * r2, y2 + s * r2);
  ctx.arc(x2, y2, r2, perp, perp + Math.PI, false);
  ctx.lineTo(x1 - c * r1, y1 - s * r1);
  ctx.arc(x1, y1, r1, perp + Math.PI, perp, false);
  ctx.closePath();
  ctx.fill();
}

/**
 * Computes realistic running gait kinematics for a single leg at cycle angle `theta` (0..2*PI).
 * Includes flight phase, high-knee recovery bend, forward reach, and midfoot/toe-off push!
 */
function getRunningLegPose(
  hipX: number,
  hipY: number,
  theta: number,
  s: number,
  isUphillHike = false
): {
  kneeX: number;
  kneeY: number;
  ankleX: number;
  ankleY: number;
  shoeAngle: number;
} {
  // Normalize theta to [0, 2*PI)
  const t = ((theta % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);

  // Hip swing: forward max around t = 0, backward push max around t = PI
  const swingAmp = isUphillHike ? 0.58 : 0.78;
  const thighAngle =
    Math.PI / 2 - Math.cos(t) * swingAmp + (isUphillHike ? -0.1 : -0.06);

  // Real knee flexion: slight bend during stance, deep flexion (tucking heel toward glute) during forward recovery (t in PI..2*PI)
  let kneeFlex = 0.22;
  if (t < Math.PI) {
    // Stance -> propulsion push-off
    kneeFlex = 0.24 + Math.sin(t) * (isUphillHike ? 0.25 : 0.16);
  } else {
    // Recovery swing forward: heel lifts high toward hamstring!
    const rec = Math.sin(t - Math.PI); // 0 -> 1 -> 0
    kneeFlex = 0.24 + Math.pow(rec, 0.85) * (isUphillHike ? 0.95 : 1.38);
  }

  const thighLen = 11.5 * s;
  const shinLen = 11.2 * s;

  const kneeX = hipX + Math.cos(thighAngle) * thighLen;
  const kneeY = hipY + Math.sin(thighAngle) * thighLen;

  const shinAngle = thighAngle + kneeFlex;
  const ankleX = kneeX + Math.cos(shinAngle) * shinLen;
  const ankleY = kneeY + Math.sin(shinAngle) * shinLen;

  // Shoe pitch relative to shin
  const shoeAngle = shinAngle - Math.PI / 2 + (t < Math.PI ? 0.12 : 0.28);

  return { kneeX, kneeY, ankleX, ankleY, shoeAngle };
}

function drawRunningShoe(
  ctx: CanvasRenderingContext2D,
  ankleX: number,
  ankleY: number,
  angle: number,
  s: number,
  upperColor: string,
  soleColor: string
): void {
  ctx.save();
  ctx.translate(ankleX, ankleY);
  ctx.rotate(angle);

  // Upper shoe body
  ctx.fillStyle = upperColor;
  ctx.beginPath();
  ctx.moveTo(-2.4 * s, -1.2 * s);
  ctx.lineTo(2.2 * s, -1.2 * s);
  ctx.quadraticCurveTo(6.8 * s, 0.2 * s, 7.2 * s, 2.2 * s);
  ctx.lineTo(-2.8 * s, 2.5 * s);
  ctx.closePath();
  ctx.fill();

  //Thick cushioned carbon-plate midsole
  ctx.fillStyle = soleColor;
  ctx.beginPath();
  ctx.roundRect(-3.0 * s, 1.8 * s, 10.4 * s, 1.7 * s, 0.8 * s);
  ctx.fill();

  ctx.restore();
}

export interface ActorDrawOptions {
  turnRateRad?: number;
  slopeGradePct?: number;
}

/**
 * Renders a lifelike, multi-joint animated athlete or vehicle directly onto the route (no rigid enclosing badge circle).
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
  ctx.save();
  ctx.translate(x, y);

  // 1. Minimalist radar dot
  if (actor === 'dot') {
    const r = 10 * scaleFactor;
    ctx.strokeStyle = 'rgba(184, 255, 0, 0.5)';
    ctx.lineWidth = 3 * scaleFactor;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.8, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#B8FF00';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#070A12';
    ctx.lineWidth = 2.4 * scaleFactor;
    ctx.stroke();
    ctx.restore();
    return;
  }

  // 2. GPS Navigation Chevron
  if (actor === 'chevron') {
    const s = scaleFactor * 1.35;
    ctx.rotate(headingRad);

    // Soft glow shadow under chevron
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 10 * s;
    ctx.fillStyle = '#B8FF00';
    ctx.strokeStyle = '#070A12';
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.moveTo(15 * s, 0);
    ctx.lineTo(-11 * s, -11 * s);
    ctx.lineTo(-5.5 * s, 0);
    ctx.lineTo(-11 * s, 11 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  // 3. Top-Down 3D-Shaded Rally / 4WD Car with Steering Front Wheels & Headlight Beams
  if (actor === 'car') {
    const s = scaleFactor * 1.35;
    const steer = Math.max(-0.42, Math.min(0.42, (opts.turnRateRad ?? 0) * 1.8));
    ctx.rotate(headingRad);

    // Volumetric dual LED headlight beams sweeping ahead
    const beamGrad = ctx.createLinearGradient(14 * s, 0, 52 * s, 0);
    beamGrad.addColorStop(0, 'rgba(202, 255, 56, 0.42)');
    beamGrad.addColorStop(1, 'rgba(202, 255, 56, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(14 * s, -7 * s);
    ctx.lineTo(52 * s, -20 * s);
    ctx.lineTo(52 * s, -1 * s);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(14 * s, 7 * s);
    ctx.lineTo(52 * s, 1 * s);
    ctx.lineTo(52 * s, 20 * s);
    ctx.closePath();
    ctx.fill();

    // Ground drop shadow under vehicle
    ctx.fillStyle = 'rgba(4, 6, 12, 0.68)';
    ctx.beginPath();
    ctx.ellipse(0, 2 * s, 19 * s, 12 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // 4 Rubber Tires (front 2 steer into curves!)
    const drawWheel = (wx: number, wy: number, angle: number) => {
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(angle);
      ctx.fillStyle = '#0F172A';
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 0.9 * s;
      ctx.beginPath();
      ctx.roundRect(-3.6 * s, -1.8 * s, 7.2 * s, 3.6 * s, 1.1 * s);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };
    drawWheel(-10 * s, -9.2 * s, 0);
    drawWheel(-10 * s, 9.2 * s, 0);
    drawWheel(9.5 * s, -9.2 * s, steer);
    drawWheel(9.5 * s, 9.2 * s, steer);

    // Sculpted Vehicle Body
    ctx.fillStyle = '#B8FF00';
    ctx.strokeStyle = '#070A12';
    ctx.lineWidth = 1.8 * s;
    ctx.beginPath();
    ctx.roundRect(-16.5 * s, -8.8 * s, 33 * s, 17.6 * s, 5.2 * s);
    ctx.fill();
    ctx.stroke();

    // Hood aerodynamic lines
    ctx.strokeStyle = 'rgba(7, 10, 18, 0.35)';
    ctx.lineWidth = 1.1 * s;
    ctx.beginPath();
    ctx.moveTo(6 * s, -5 * s);
    ctx.lineTo(14.5 * s, -4 * s);
    ctx.moveTo(6 * s, 5 * s);
    ctx.lineTo(14.5 * s, 4 * s);
    ctx.stroke();

    // Dark Glass Cabin (Windshield + Windows + Rear Glass)
    ctx.fillStyle = '#0B101D';
    ctx.beginPath();
    ctx.roundRect(-9.5 * s, -7 * s, 16.5 * s, 14 * s, 3.2 * s);
    ctx.fill();

    // Cabin Roof Panel with Sport Stripe
    ctx.fillStyle = '#F1F5FF';
    ctx.beginPath();
    ctx.roundRect(-6.5 * s, -5.2 * s, 9 * s, 10.4 * s, 2 * s);
    ctx.fill();

    // Side Mirrors
    ctx.fillStyle = '#B8FF00';
    ctx.beginPath();
    ctx.roundRect(4.5 * s, -10.8 * s, 2.6 * s, 2.2 * s, 0.8 * s);
    ctx.roundRect(4.5 * s, 8.6 * s, 2.6 * s, 2.2 * s, 0.8 * s);
    ctx.fill();

    // Bright Headlights & Glowing Red Tail Lights
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(15 * s, -7.2 * s, 1.8 * s, 3.4 * s);
    ctx.fillRect(15 * s, 3.8 * s, 1.8 * s, 3.4 * s);

    ctx.fillStyle = '#FF3355';
    ctx.fillRect(-16.8 * s, -7.4 * s, 2.1 * s, 4 * s);
    ctx.fillRect(-16.8 * s, 3.4 * s, 2.1 * s, 4 * s);

    ctx.restore();
    return;
  }

  // ==================== SIDE-VIEW REAL CHARACTERS & TWO-WHEELERS ====================
  // Anchor `y` near the ground contact point so the runner's feet / bike tires actually touch the GPS track!
  const s = scaleFactor * 1.28;
  const facingLeft = Math.cos(headingRad) < -0.04;

  // Dynamic speed streaks behind character (in opposite direction of travel)
  ctx.save();
  ctx.rotate(headingRad);
  for (let i = 0; i < 3; i++) {
    const streakPhase = ((phaseRad * 0.7 + i * 2.1) % (Math.PI * 2)) / (Math.PI * 2);
    const sx = -14 * s - streakPhase * 22 * s;
    const sy = (i - 1) * 6.5 * s;
    const len = (9 - streakPhase * 6) * s;
    ctx.strokeStyle = `rgba(184, 255, 0, ${(1 - streakPhase) * 0.45})`;
    ctx.lineWidth = 1.6 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx - len, sy);
    ctx.stroke();
  }
  ctx.restore();

  if (facingLeft) {
    ctx.scale(-1, 1);
  }

  // Subtle terrain slope pitch (-12 deg to +12 deg)
  const grade = opts.slopeGradePct ?? 0;
  const pitchRad = Math.max(-0.2, Math.min(0.2, -grade * 0.01));
  ctx.rotate(pitchRad);

  // Subtle dark rim halo via canvas shadow so limb silhouettes pop cleanly over bright route crossings
  ctx.shadowColor = 'rgba(4, 6, 14, 0.88)';
  ctx.shadowBlur = 7 * s;
  ctx.shadowOffsetY = 1.5 * s;

  // ==================== 4. REAL ARTICULATED ROAD RUNNER ====================
  if (actor === 'runner') {
    // Vertical flight bounce (2 bounces per full L+R stride cycle)
    const flightBounce = Math.abs(Math.sin(phaseRad)) * 3.4 * s;
    const groundY = 4 * s;

    // Dynamic ground contact shadow (shrinks slightly when runner is airborne!)
    const shadowScale = 1 - (flightBounce / (3.4 * s)) * 0.25;
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(4, 6, 14, 0.65)';
    ctx.beginPath();
    ctx.ellipse(0, groundY + 1.5 * s, 14 * s * shadowScale, 3.8 * s * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const hipX = -1 * s;
    const hipY = -18 * s - flightBounce;
    const shoulderX = 3.2 * s;
    const shoulderY = -31.5 * s - flightBounce;

    const farLeg = getRunningLegPose(hipX, hipY, phaseRad + Math.PI, s, false);
    const nearLeg = getRunningLegPose(hipX, hipY, phaseRad, s, false);

    // Arm swing counter-balances opposite leg!
    const drawArm = (armTheta: number, isNear: boolean) => {
      const swing = Math.cos(armTheta); // +1 forward, -1 backward
      const upperAngle = Math.PI / 2 - swing * 0.72 + 0.1;
      const elbowBend = swing > 0 ? -1.45 - swing * 0.25 : -1.15;
      const upperLen = 8.4 * s;
      const foreLen = 8.0 * s;

      const elbowX = shoulderX + Math.cos(upperAngle) * upperLen;
      const elbowY = shoulderY + Math.sin(upperAngle) * upperLen;
      const handX = elbowX + Math.cos(upperAngle + elbowBend) * foreLen;
      const handY = elbowY + Math.sin(upperAngle + elbowBend) * foreLen;

      const skin = isNear ? '#F8FAFC' : '#94A3B8';
      drawTaperedLimb(ctx, shoulderX, shoulderY, elbowX, elbowY, 2.3 * s, 1.9 * s, skin);
      drawTaperedLimb(ctx, elbowX, elbowY, handX, handY, 1.9 * s, 1.5 * s, skin);

      // GPS Sport Watch on near wrist!
      if (isNear) {
        const wx = elbowX + (handX - elbowX) * 0.8;
        const wy = elbowY + (handY - elbowY) * 0.8;
        ctx.fillStyle = '#070A12';
        ctx.beginPath();
        ctx.arc(wx, wy, 1.8 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#B8FF00';
        ctx.beginPath();
        ctx.arc(wx, wy, 1.0 * s, 0, Math.PI * 2);
        ctx.fill();
      }

      // Fist
      ctx.fillStyle = skin;
      ctx.beginPath();
      ctx.arc(handX, handY, 1.8 * s, 0, Math.PI * 2);
      ctx.fill();
    };

    // A) FAR ARM & FAR LEG (shaded behind torso for true 3D depth)
    drawArm(phaseRad, false);
    drawTaperedLimb(ctx, hipX, hipY, farLeg.kneeX, farLeg.kneeY, 3.3 * s, 2.4 * s, '#94A3B8');
    drawTaperedLimb(ctx, farLeg.kneeX, farLeg.kneeY, farLeg.ankleX, farLeg.ankleY, 2.3 * s, 1.5 * s, '#94A3B8');
    drawRunningShoe(ctx, farLeg.ankleX, farLeg.ankleY, farLeg.shoeAngle, s, '#CBD5E1', '#22E5B6');

    // B) ATHLETIC TORSO (Electric Lime Racing Singlet + Dark Shorts)
    ctx.fillStyle = '#B8FF00';
    ctx.beginPath();
    ctx.moveTo(shoulderX - 3.6 * s, shoulderY - 1 * s);
    ctx.lineTo(shoulderX + 3.8 * s, shoulderY + 0.5 * s);
    ctx.lineTo(hipX + 3.4 * s, hipY - 1 * s);
    ctx.lineTo(hipX - 3.8 * s, hipY - 1.5 * s);
    ctx.closePath();
    ctx.fill();

    // Chest racing stripe on singlet
    ctx.fillStyle = '#0D111D';
    ctx.beginPath();
    ctx.moveTo(shoulderX - 0.5 * s, shoulderY + 3.5 * s);
    ctx.lineTo(shoulderX + 3.5 * s, shoulderY + 4.2 * s);
    ctx.lineTo(shoulderX + 3.0 * s, shoulderY + 6.8 * s);
    ctx.lineTo(shoulderX - 1.0 * s, shoulderY + 6.1 * s);
    ctx.closePath();
    ctx.fill();

    // Running Shorts
    ctx.fillStyle = '#1E293B';
    ctx.strokeStyle = '#B8FF00';
    ctx.lineWidth = 1.1 * s;
    ctx.beginPath();
    ctx.roundRect(hipX - 4.0 * s, hipY - 2.5 * s, 7.8 * s, 5.8 * s, 2 * s);
    ctx.fill();
    ctx.stroke();

    // C) NECK, HEAD, SPORTY HAIR & RUNNING VISOR
    const headX = shoulderX + 2.2 * s;
    const headY = shoulderY - 6.6 * s;
    drawTaperedLimb(ctx, shoulderX + 0.5 * s, shoulderY, headX - 0.5 * s, headY + 2 * s, 2.0 * s, 1.8 * s, '#F8FAFC');

    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.arc(headX, headY, 4.4 * s, 0, Math.PI * 2);
    ctx.fill();

    // Athletic hair / cap crown + Lime Visor Brim
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(headX - 0.4 * s, headY - 0.8 * s, 4.5 * s, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();

    ctx.strokeStyle = '#B8FF00';
    ctx.lineWidth = 2.0 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(headX + 1.5 * s, headY - 2.0 * s);
    ctx.lineTo(headX + 7.2 * s, headY - 1.1 * s);
    ctx.stroke();

    // D) NEAR LEG (Full foreground muscle highlight + Carbon Running Shoe)
    drawTaperedLimb(ctx, hipX, hipY, nearLeg.kneeX, nearLeg.kneeY, 3.5 * s, 2.5 * s, '#F8FAFC');
    drawTaperedLimb(ctx, nearLeg.kneeX, nearLeg.kneeY, nearLeg.ankleX, nearLeg.ankleY, 2.4 * s, 1.6 * s, '#F8FAFC');
    drawRunningShoe(ctx, nearLeg.ankleX, nearLeg.ankleY, nearLeg.shoeAngle, s, '#B8FF00', '#FFFFFF');

    // E) NEAR ARM
    drawArm(phaseRad + Math.PI, true);

    ctx.restore();
    return;
  }

  // ==================== 5. REAL TRAIL RUNNER / MOUNTAIN HIKER (CARRIER & DUAL POLES) ====================
  if (actor === 'trail-hiker') {
    const flightBounce = Math.abs(Math.sin(phaseRad)) * 2.2 * s;
    const groundY = 4 * s;

    ctx.save();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(4, 6, 14, 0.65)';
    ctx.beginPath();
    ctx.ellipse(0, groundY + 1.5 * s, 15 * s, 4 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const hipX = -1.5 * s;
    const hipY = -17.5 * s - flightBounce;
    const shoulderX = 2.6 * s;
    const shoulderY = -30.5 * s - flightBounce;

    const farLeg = getRunningLegPose(hipX, hipY, phaseRad + Math.PI, s, true);
    const nearLeg = getRunningLegPose(hipX, hipY, phaseRad, s, true);

    const drawPoleArm = (armTheta: number, isNear: boolean) => {
      const swing = Math.cos(armTheta);
      const handX = shoulderX + (5.5 + swing * 5.8) * s;
      const handY = shoulderY + (6.5 - swing * 2.2) * s;
      const elbow = solveTwoBoneIk(
        shoulderX,
        shoulderY,
        handX,
        handY,
        8.2 * s,
        8.0 * s,
        1
      );

      const sleeve = isNear ? '#F8FAFC' : '#94A3B8';
      // Trekking pole shaft + mud basket
      const poleTipX = handX + (2.5 - swing * 2.8) * s;
      const poleTipY = groundY + (swing > 0 ? 0.5 : -1.5) * s;
      ctx.strokeStyle = isNear ? '#B8FF00' : '#647494';
      ctx.lineWidth = 1.6 * s;
      ctx.beginPath();
      ctx.moveTo(handX, handY - 2.5 * s);
      ctx.lineTo(poleTipX, poleTipY);
      ctx.stroke();

      // Mud/snow basket near tip
      ctx.beginPath();
      ctx.moveTo(poleTipX - 1.8 * s, poleTipY - 2.2 * s);
      ctx.lineTo(poleTipX + 1.8 * s, poleTipY - 2.2 * s);
      ctx.stroke();

      drawTaperedLimb(ctx, shoulderX, shoulderY, elbow.jx, elbow.jy, 2.3 * s, 1.9 * s, sleeve);
      drawTaperedLimb(ctx, elbow.jx, elbow.jy, handX, handY, 1.9 * s, 1.5 * s, sleeve);
    };

    // Far pole & leg
    drawPoleArm(phaseRad, false);
    drawTaperedLimb(ctx, hipX, hipY, farLeg.kneeX, farLeg.kneeY, 3.4 * s, 2.5 * s, '#64748B');
    drawTaperedLimb(ctx, farLeg.kneeX, farLeg.kneeY, farLeg.ankleX, farLeg.ankleY, 2.4 * s, 1.7 * s, '#64748B');
    drawRunningShoe(ctx, farLeg.ankleX, farLeg.ankleY, farLeg.shoeAngle, s, '#475569', '#22E5B6');

    // Expedition Mountain Carrier Backpack (with top lid & sleeping roll)
    ctx.fillStyle = '#0D9488';
    ctx.strokeStyle = '#22E5B6';
    ctx.lineWidth = 1.3 * s;
    ctx.beginPath();
    ctx.roundRect(shoulderX - 10.5 * s, shoulderY - 3.5 * s, 7.8 * s, 15 * s, 2.8 * s);
    ctx.fill();
    ctx.stroke();

    // Top roll pad on carrier
    ctx.fillStyle = '#B8FF00';
    ctx.beginPath();
    ctx.arc(shoulderX - 6.6 * s, shoulderY - 4.2 * s, 2.6 * s, 0, Math.PI * 2);
    ctx.fill();

    // Torso Jacket & Cargo Trail Shorts
    ctx.fillStyle = '#B8FF00';
    ctx.beginPath();
    ctx.moveTo(shoulderX - 3.5 * s, shoulderY - 1 * s);
    ctx.lineTo(shoulderX + 3.8 * s, shoulderY + 0.5 * s);
    ctx.lineTo(hipX + 3.5 * s, hipY);
    ctx.lineTo(hipX - 3.8 * s, hipY - 1 * s);
    ctx.closePath();
    ctx.fill();

    // Backpack harness strap across chest
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.8 * s;
    ctx.beginPath();
    ctx.moveTo(shoulderX - 2.5 * s, shoulderY);
    ctx.lineTo(hipX + 2.2 * s, hipY - 2 * s);
    ctx.stroke();

    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.roundRect(hipX - 4 * s, hipY - 2.2 * s, 7.8 * s, 6.2 * s, 2 * s);
    ctx.fill();

    // Head + Adventure Hat + Headlamp
    const headX = shoulderX + 2.2 * s;
    const headY = shoulderY - 6.4 * s;
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.arc(headX, headY, 4.3 * s, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.arc(headX, headY - 1 * s, 4.4 * s, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#22E5B6';
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.moveTo(headX - 5.5 * s, headY - 1.5 * s);
    ctx.lineTo(headX + 6.8 * s, headY - 1.2 * s);
    ctx.stroke();

    // Near Leg + Trail Boot
    drawTaperedLimb(ctx, hipX, hipY, nearLeg.kneeX, nearLeg.kneeY, 3.5 * s, 2.5 * s, '#F8FAFC');
    drawTaperedLimb(ctx, nearLeg.kneeX, nearLeg.kneeY, nearLeg.ankleX, nearLeg.ankleY, 2.5 * s, 1.8 * s, '#F8FAFC');
    drawRunningShoe(ctx, nearLeg.ankleX, nearLeg.ankleY, nearLeg.shoeAngle, s, '#22E5B6', '#B8FF00');

    // Near Arm + Foreground Trekking Pole
    drawPoleArm(phaseRad + Math.PI, true);

    ctx.restore();
    return;
  }

  // ==================== 6. REAL ARTICULATED CYCLIST (IK PEDALING LEGS & SPOKED WHEELS) ====================
  if (actor === 'bicycle') {
    const wheelR = 8.4 * s;
    const rearX = -11.5 * s;
    const frontX = 12.0 * s;
    const wheelY = -4 * s;
    const crankX = -1.2 * s;
    const crankY = -4.2 * s;
    const crankR = 3.8 * s;

    // Ground shadow
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(4, 6, 14, 0.65)';
    ctx.beginPath();
    ctx.ellipse(0, wheelY + wheelR + 1.2 * s, 21 * s, 3.8 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Far Leg Pedaling via 2-bone IK (Hip -> Knee -> Far Pedal!)
    const saddleX = -5.8 * s;
    const saddleY = -17.5 * s;
    const hipX = -4.8 * s;
    const hipY = -19.2 * s;

    const farPedalX = crankX + Math.cos(phaseRad + Math.PI) * crankR;
    const farPedalY = crankY + Math.sin(phaseRad + Math.PI) * crankR;
    const farKnee = solveTwoBoneIk(hipX, hipY, farPedalX, farPedalY, 9.8 * s, 9.6 * s, -1);
    drawTaperedLimb(ctx, hipX, hipY, farKnee.jx, farKnee.jy, 3.0 * s, 2.2 * s, '#94A3B8');
    drawTaperedLimb(ctx, farKnee.jx, farKnee.jy, farPedalX, farPedalY, 2.1 * s, 1.5 * s, '#94A3B8');

    // Spinning Aero Road Wheels (Tires, Rims & 6 Rotating Spokes)
    for (const wx of [rearX, frontX]) {
      // Tire
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 3.2 * s;
      ctx.beginPath();
      ctx.arc(wx, wheelY, wheelR, 0, Math.PI * 2);
      ctx.stroke();

      // Bright Aero Rim
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1.5 * s;
      ctx.beginPath();
      ctx.arc(wx, wheelY, wheelR - 0.8 * s, 0, Math.PI * 2);
      ctx.stroke();

      // 3 Diameter Spoke Lines (6 spokes rotating at 2x phase speed!)
      ctx.strokeStyle = 'rgba(184, 255, 0, 0.72)';
      ctx.lineWidth = 1.0 * s;
      for (let sp = 0; sp < 3; sp++) {
        const ang = phaseRad * 1.6 + (sp * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(
          wx - Math.cos(ang) * (wheelR - 1.2 * s),
          wheelY - Math.sin(ang) * (wheelR - 1.2 * s)
        );
        ctx.lineTo(
          wx + Math.cos(ang) * (wheelR - 1.2 * s),
          wheelY + Math.sin(ang) * (wheelR - 1.2 * s)
        );
        ctx.stroke();
      }
    }

    // Aero Carbon Diamond Bicycle Frame
    ctx.strokeStyle = '#B8FF00';
    ctx.lineWidth = 2.4 * s;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    // Rear triangle: rear axle -> crank -> seat cluster -> rear axle
    ctx.moveTo(rearX, wheelY);
    ctx.lineTo(crankX, crankY);
    ctx.lineTo(saddleX + 0.8 * s, saddleY + 2 * s);
    ctx.closePath();
    // Main triangle: crank -> head tube -> seat cluster
    const headTubeX = 7.8 * s;
    const headTubeY = -15.5 * s;
    ctx.moveTo(crankX, crankY);
    ctx.lineTo(headTubeX, headTubeY + 2 * s);
    ctx.lineTo(saddleX + 0.8 * s, saddleY + 2 * s);
    // Front aero fork
    ctx.moveTo(frontX, wheelY);
    ctx.lineTo(headTubeX, headTubeY);
    ctx.stroke();

    // Drop Handlebars & Saddle
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 2.0 * s;
    ctx.beginPath();
    ctx.moveTo(saddleX - 2.6 * s, saddleY);
    ctx.lineTo(saddleX + 2.4 * s, saddleY);
    ctx.moveTo(headTubeX, headTubeY);
    ctx.lineTo(headTubeX + 3.6 * s, headTubeY);
    ctx.arc(headTubeX + 3.6 * s, headTubeY + 2.2 * s, 2.2 * s, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();

    // Cyclist Aero Torso, Jersey, Arms & Aero Helmet
    const shoulderX = 3.6 * s;
    const shoulderY = -25.2 * s + Math.sin(phaseRad * 2) * 0.6 * s;
    ctx.fillStyle = '#B8FF00';
    ctx.beginPath();
    ctx.moveTo(hipX - 2.5 * s, hipY);
    ctx.lineTo(shoulderX - 1 * s, shoulderY - 2.2 * s);
    ctx.lineTo(shoulderX + 2.5 * s, shoulderY + 1 * s);
    ctx.lineTo(hipX + 2.5 * s, hipY + 1.5 * s);
    ctx.closePath();
    ctx.fill();

    // Cycling Bib Shorts
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.arc(hipX, hipY, 3.6 * s, 0, Math.PI * 2);
    ctx.fill();

    // Near Pedaling Leg (IK Hip -> Knee -> Near Pedal!)
    const nearPedalX = crankX + Math.cos(phaseRad) * crankR;
    const nearPedalY = crankY + Math.sin(phaseRad) * crankR;
    const nearKnee = solveTwoBoneIk(hipX, hipY, nearPedalX, nearPedalY, 9.8 * s, 9.6 * s, -1);
    drawTaperedLimb(ctx, hipX, hipY, nearKnee.jx, nearKnee.jy, 3.3 * s, 2.3 * s, '#F8FAFC');
    drawTaperedLimb(ctx, nearKnee.jx, nearKnee.jy, nearPedalX, nearPedalY, 2.2 * s, 1.5 * s, '#F8FAFC');
    drawRunningShoe(ctx, nearPedalX, nearPedalY, 0.1, s * 0.85, '#B8FF00', '#FFFFFF');

    // Cyclist Forearm gripping hoods
    const handX = headTubeX + 4.4 * s;
    const handY = headTubeY + 1.2 * s;
    const elbow = solveTwoBoneIk(shoulderX, shoulderY, handX, handY, 6.8 * s, 6.8 * s, 1);
    drawTaperedLimb(ctx, shoulderX, shoulderY, elbow.jx, elbow.jy, 2.1 * s, 1.7 * s, '#F8FAFC');
    drawTaperedLimb(ctx, elbow.jx, elbow.jy, handX, handY, 1.7 * s, 1.4 * s, '#F8FAFC');

    // Head + Aero Cycling Helmet + Visor Glasses
    const headX = shoulderX + 4.2 * s;
    const headY = shoulderY - 3.6 * s;
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.arc(headX, headY, 3.8 * s, 0, Math.PI * 2);
    ctx.fill();

    // Aero Helmet Shell
    ctx.fillStyle = '#B8FF00';
    ctx.beginPath();
    ctx.moveTo(headX - 5.5 * s, headY - 1.5 * s);
    ctx.quadraticCurveTo(headX, headY - 6.5 * s, headX + 4.8 * s, headY - 1.2 * s);
    ctx.closePath();
    ctx.fill();

    // Dark Sport Sunglasses
    ctx.fillStyle = '#070A12';
    ctx.fillRect(headX + 1.2 * s, headY - 1.2 * s, 3.2 * s, 1.8 * s);

    ctx.restore();
    return;
  }

  // ==================== 7. REAL SPORT-TOURING MOTORCYCLE ====================
  if (actor === 'motorcycle') {
    const vib = Math.sin(phaseRad * 4) * 0.45 * s;
    const wheelR = 7.6 * s;
    const rearX = -12 * s;
    const frontX = 12.5 * s;
    const wheelY = -3.8 * s;

    // Headlight beam ahead
    const beam = ctx.createLinearGradient(frontX + 4 * s, -14 * s, frontX + 38 * s, -6 * s);
    beam.addColorStop(0, 'rgba(202, 255, 56, 0.45)');
    beam.addColorStop(1, 'rgba(202, 255, 56, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(frontX + 2 * s, -14.5 * s + vib);
    ctx.lineTo(frontX + 38 * s, -22 * s);
    ctx.lineTo(frontX + 38 * s, -2 * s);
    ctx.closePath();
    ctx.fill();

    // Ground shadow
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(4, 6, 14, 0.7)';
    ctx.beginPath();
    ctx.ellipse(0, wheelY + wheelR + 1.2 * s, 22 * s, 4.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Fat Motorcycle Tires + Brake Discs + Spinning Alloy Spokes
    for (const wx of [rearX, frontX]) {
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 4.0 * s;
      ctx.beginPath();
      ctx.arc(wx, wheelY, wheelR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1.6 * s;
      ctx.beginPath();
      ctx.arc(wx, wheelY, wheelR - 1.4 * s, 0, Math.PI * 2);
      ctx.stroke();

      for (let sp = 0; sp < 3; sp++) {
        const ang = phaseRad * 2.2 + (sp * Math.PI) / 3;
        ctx.strokeStyle = '#B8FF00';
        ctx.lineWidth = 1.2 * s;
        ctx.beginPath();
        ctx.moveTo(
          wx - Math.cos(ang) * (wheelR - 2 * s),
          wheelY - Math.sin(ang) * (wheelR - 2 * s)
        );
        ctx.lineTo(
          wx + Math.cos(ang) * (wheelR - 2 * s),
          wheelY + Math.sin(ang) * (wheelR - 2 * s)
        );
        ctx.stroke();
      }
    }

    // Swingarm, Engine Block & Exhaust Pipe
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.roundRect(-5 * s, -11 * s + vib, 9.5 * s, 7.5 * s, 2 * s);
    ctx.fill();

    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 2.6 * s;
    ctx.beginPath();
    ctx.moveTo(-2 * s, -5 * s + vib);
    ctx.lineTo(-15.5 * s, -7.5 * s + vib);
    ctx.stroke();

    // Front Inverted Fork
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 2.5 * s;
    ctx.beginPath();
    ctx.moveTo(frontX, wheelY);
    ctx.lineTo(6.8 * s, -17.5 * s + vib);
    ctx.stroke();

    // Sculpted Sport-Touring Tank & Fairing
    ctx.fillStyle = '#B8FF00';
    ctx.beginPath();
    ctx.moveTo(-14.5 * s, -12.5 * s + vib);
    ctx.lineTo(-3 * s, -13 * s + vib);
    ctx.quadraticCurveTo(3 * s, -18.5 * s + vib, 12.8 * s, -15 * s + vib);
    ctx.lineTo(9.5 * s, -9.5 * s + vib);
    ctx.lineTo(-7.5 * s, -9.5 * s + vib);
    ctx.closePath();
    ctx.fill();

    // Full-Face Helmeted Rider in Touring Jacket & Boots
    const hipX = -4.5 * s;
    const hipY = -14.5 * s + vib;
    const shoulderX = 2.2 * s;
    const shoulderY = -24.5 * s + vib;

    // Rider leg bent on footpeg
    drawTaperedLimb(ctx, hipX, hipY, 0.5 * s, -9.5 * s + vib, 3.2 * s, 2.5 * s, '#1E293B');
    drawTaperedLimb(ctx, 0.5 * s, -9.5 * s + vib, -2.5 * s, -4.5 * s + vib, 2.4 * s, 1.9 * s, '#F8FAFC');

    // Rider jacket torso
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.moveTo(hipX - 3 * s, hipY);
    ctx.lineTo(shoulderX - 2.2 * s, shoulderY);
    ctx.lineTo(shoulderX + 2.8 * s, shoulderY + 1.2 * s);
    ctx.lineTo(hipX + 2.5 * s, hipY + 1 * s);
    ctx.closePath();
    ctx.fill();

    // Rider arm holding handlebars
    drawTaperedLimb(ctx, shoulderX, shoulderY, 7.5 * s, -17 * s + vib, 2.2 * s, 1.6 * s, '#B8FF00');

    // Full-face Helmet + Dark Visor
    const headX = shoulderX + 3.2 * s;
    const headY = shoulderY - 4.5 * s;
    ctx.fillStyle = '#B8FF00';
    ctx.beginPath();
    ctx.arc(headX, headY, 4.6 * s, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#070A12';
    ctx.beginPath();
    ctx.moveTo(headX + 0.8 * s, headY - 2.2 * s);
    ctx.lineTo(headX + 4.7 * s, headY - 1.2 * s);
    ctx.lineTo(headX + 4.4 * s, headY + 1.4 * s);
    ctx.lineTo(headX + 1.0 * s, headY + 0.8 * s);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}
