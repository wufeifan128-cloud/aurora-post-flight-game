// The mail plane, drawn from a chase camera: cream and post-red
// high-wing monoplane on skis, gold post-horn roundel, blinking nav
// lights and a blurred propeller disc. Pure canvas paths, no images.

export function drawAircraft(ctx, cx, cy, scale, bank, pitch, t, opts = {}) {
  const s = scale;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(bank);
  // Pitch foreshortens the fuselage and lifts the nose.
  const noseLift = pitch * 26 * s;
  ctx.translate(0, -noseLift * 0.35);

  const cream = '#f3e5c8';
  const creamShade = '#d9c49c';
  const red = '#b23a2e';
  const redDark = '#8c2b21';
  const ink = '#26303e';

  // Soft shadow glow under the wings from the aurora light.
  ctx.fillStyle = 'rgba(90, 220, 190, 0.10)';
  ctx.beginPath();
  ctx.ellipse(0, 34 * s, 118 * s, 20 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // Main wing: long tapered panels with red tips and cream underside.
  for (const side of [-1, 1]) {
    const tipX = side * 128 * s;
    const tipY = -16 * s - pitch * 8 * s;
    const rootY = 2 * s;
    const grad = ctx.createLinearGradient(0, rootY, tipX, tipY);
    grad.addColorStop(0, cream);
    grad.addColorStop(0.78, creamShade);
    grad.addColorStop(0.79, red);
    grad.addColorStop(1, redDark);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(side * 10 * s, rootY - 13 * s);
    ctx.lineTo(tipX, tipY - 6 * s);
    ctx.quadraticCurveTo(side * 136 * s, tipY, tipX, tipY + 7 * s);
    ctx.lineTo(side * 12 * s, rootY + 12 * s);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(38, 48, 62, 0.55)';
    ctx.lineWidth = 1.6 * s;
    ctx.stroke();
    // Aileron hinge line.
    ctx.strokeStyle = 'rgba(38, 48, 62, 0.35)';
    ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.moveTo(side * 62 * s, -4 * s - pitch * 4 * s);
    ctx.lineTo(side * 122 * s, tipY + 3 * s);
    ctx.stroke();
    // Wing strut down to the fuselage.
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.4 * s;
    ctx.beginPath();
    ctx.moveTo(side * 58 * s, -2 * s);
    ctx.lineTo(side * 13 * s, 30 * s);
    ctx.stroke();
  }

  // Fuselage: a tapered body running away from the camera to the nose.
  const bodyGrad = ctx.createLinearGradient(-20 * s, 0, 20 * s, 0);
  bodyGrad.addColorStop(0, redDark);
  bodyGrad.addColorStop(0.32, red);
  bodyGrad.addColorStop(0.52, '#c94a38');
  bodyGrad.addColorStop(0.75, red);
  bodyGrad.addColorStop(1, redDark);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-17 * s, 34 * s);
  ctx.quadraticCurveTo(-21 * s, -6 * s, -11 * s, -34 * s - noseLift);
  ctx.quadraticCurveTo(0, -44 * s - noseLift, 11 * s, -34 * s - noseLift);
  ctx.quadraticCurveTo(21 * s, -6 * s, 17 * s, 34 * s);
  ctx.quadraticCurveTo(0, 44 * s, -17 * s, 34 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(38, 48, 62, 0.6)';
  ctx.lineWidth = 1.6 * s;
  ctx.stroke();

  // Cream cheatline down the spine.
  ctx.fillStyle = cream;
  ctx.beginPath();
  ctx.moveTo(-6 * s, 36 * s);
  ctx.quadraticCurveTo(-8 * s, -8 * s, -4 * s, -36 * s - noseLift);
  ctx.lineTo(4 * s, -36 * s - noseLift);
  ctx.quadraticCurveTo(8 * s, -8 * s, 6 * s, 36 * s);
  ctx.quadraticCurveTo(0, 41 * s, -6 * s, 36 * s);
  ctx.closePath();
  ctx.fill();

  // Cabin glazing just ahead of the wing.
  ctx.fillStyle = '#9fd8e8';
  ctx.beginPath();
  ctx.ellipse(0, -26 * s - noseLift * 0.8, 10.5 * s, 8 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath();
  ctx.ellipse(-3.5 * s, -29 * s - noseLift * 0.8, 4 * s, 2.6 * s, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.4 * s;
  ctx.beginPath();
  ctx.moveTo(0, -34 * s - noseLift * 0.8);
  ctx.lineTo(0, -18 * s - noseLift * 0.8);
  ctx.stroke();

  // Gold post-horn roundel on the rear fuselage.
  const ry = 14 * s;
  ctx.fillStyle = '#e8b64c';
  ctx.beginPath();
  ctx.arc(0, ry, 9.5 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a6420';
  ctx.lineWidth = 1.4 * s;
  ctx.stroke();
  ctx.strokeStyle = '#6e4f16';
  ctx.lineWidth = 2 * s;
  ctx.beginPath();
  ctx.arc(-1 * s, ry, 4.6 * s, Math.PI * 0.15, Math.PI * 1.75);
  ctx.stroke();
  ctx.fillStyle = '#6e4f16';
  ctx.beginPath();
  ctx.moveTo(3 * s, ry - 5.5 * s);
  ctx.lineTo(8 * s, ry - 8 * s);
  ctx.lineTo(6.4 * s, ry - 1.5 * s);
  ctx.closePath();
  ctx.fill();

  // Tailplane and fin, nearest the camera.
  for (const side of [-1, 1]) {
    ctx.fillStyle = side < 0 ? creamShade : cream;
    ctx.beginPath();
    ctx.moveTo(side * 6 * s, 34 * s);
    ctx.lineTo(side * 52 * s, 26 * s);
    ctx.quadraticCurveTo(side * 58 * s, 31 * s, side * 50 * s, 37 * s);
    ctx.lineTo(side * 8 * s, 44 * s);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(38, 48, 62, 0.5)';
    ctx.lineWidth = 1.3 * s;
    ctx.stroke();
  }
  ctx.fillStyle = red;
  ctx.beginPath();
  ctx.moveTo(-3 * s, 40 * s);
  ctx.quadraticCurveTo(-4 * s, 8 * s, 0, -2 * s);
  ctx.quadraticCurveTo(5 * s, 10 * s, 4 * s, 40 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = cream;
  ctx.font = `bold ${11 * s}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.fillText('AP', 0.5 * s, 30 * s);

  // Skis and their struts below the fuselage.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.moveTo(side * 10 * s, 34 * s);
    ctx.lineTo(side * 22 * s, 58 * s);
    ctx.moveTo(side * 4 * s, 40 * s);
    ctx.lineTo(side * 22 * s, 58 * s);
    ctx.stroke();
    ctx.strokeStyle = '#5a4632';
    ctx.lineWidth = 4.6 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(side * 22 * s - 26 * s, 62 * s);
    ctx.lineTo(side * 22 * s + 20 * s, 62 * s);
    ctx.quadraticCurveTo(side * 22 * s + 30 * s, 60 * s, side * 22 * s + 31 * s, 52 * s);
    ctx.stroke();
    ctx.lineCap = 'butt';
  }

  // Propeller disc at the nose, with two ghost blades.
  const propY = -46 * s - noseLift;
  const propR = 36 * s;
  ctx.fillStyle = 'rgba(220, 232, 244, 0.11)';
  ctx.beginPath();
  ctx.ellipse(0, propY, propR, propR * 0.92, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(220, 232, 244, 0.35)';
  ctx.lineWidth = 1.6 * s;
  ctx.stroke();
  const bladeAngle = (opts.propAngle ?? t * 40) % Math.PI;
  ctx.strokeStyle = 'rgba(30, 36, 46, 0.55)';
  ctx.lineWidth = 5 * s;
  ctx.lineCap = 'round';
  for (const off of [0, Math.PI / 2]) {
    const a = bladeAngle + off;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * -propR * 0.92, propY + Math.sin(a) * -propR * 0.85);
    ctx.lineTo(Math.cos(a) * propR * 0.92, propY + Math.sin(a) * propR * 0.85);
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
  ctx.fillStyle = '#e8b64c';
  ctx.beginPath();
  ctx.arc(0, propY, 4.6 * s, 0, Math.PI * 2);
  ctx.fill();

  // Navigation lights: red port, green starboard, white tail strobe.
  const blink = (phase) => (Math.sin(t * 4.4 + phase) > 0.55 ? 1 : 0.25);
  const lamp = (x, y, color, alpha) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 14 * s;
    ctx.beginPath();
    ctx.arc(x, y, 3.6 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  lamp(-132 * s, -14 * s - pitch * 8 * s, '#ff4b3e', blink(0));
  lamp(132 * s, -14 * s - pitch * 8 * s, '#3eff7a', blink(0));
  lamp(0, 45 * s, '#ffffff', blink(2.4));

  // Damage smoke curling off the cowling.
  if (opts.smoke) {
    for (let i = 0; i < 7; i++) {
      const p = ((t * 0.55 + i / 7) % 1);
      ctx.fillStyle = `rgba(52, 56, 64, ${0.34 * (1 - p)})`;
      ctx.beginPath();
      ctx.arc(
        Math.sin(p * 9 + i) * 12 * s * p,
        propY + 8 * s + p * 95 * s,
        (6 + p * 26) * s,
        0, Math.PI * 2,
      );
      ctx.fill();
    }
  }

  ctx.restore();
}
