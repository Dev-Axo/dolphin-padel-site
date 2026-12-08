// Dolphin: Padel website preview: padel-specific shaders and their interaction.
// Engine: Shaders (github.com/shader-effects-inc/shaders), vanilla single-file build.
import { createShader, defineShader, wgsl, transformColor } from './vendor/shaders-lite.js';

const narrow = () => innerWidth < 960;
const isNarrow = narrow();
const C = { night: '#061634', navy: '#0a234f', court: '#1d4ed8', blue: '#2a6af0', sky: '#aaf2fc', lime: '#d7f35a', limeDeep: '#b9dc2c', cream: '#fffdf2', orange: '#ff6a3d' };

/* ------------------------------------------------------------------------------------------------
 * PadelCourt: a ray-traced padel court. 20 × 10 m surface with real line positions (service lines
 * 6.95 m from the net), glass back walls with mesh above, glass/mesh side walls, the net, four
 * players, the ball with its floor shadow, a glowing trail and a tap pulse. The camera, ball,
 * players and trail are plain numbers that JS updates every frame.
 * ---------------------------------------------------------------------------------------------- */
const TRAIL = 12;
const num = (v) => ({ default: v });
const courtProps = {
  camX: num(0), camY: num(7), camZ: num(-7), tgtX: num(0), tgtY: num(0), tgtZ: num(10), focal: num(1.5),
  ballX: num(0), ballY: num(1), ballZ: num(5), ballR: num(0.16), ballOn: num(1),
  p0x: num(-2.5), p0z: num(3), p1x: num(2.5), p1z: num(3), p2x: num(-2.5), p2z: num(17), p3x: num(2.5), p3z: num(17), playersOn: num(1),
  trailOn: num(1), trailWidth: num(0.07),
  pulseX: num(0.5), pulseY: num(0.5), pulseR: num(0), pulseA: num(0),
  courtColor: { default: '#2459d6', transform: transformColor },
  lineColor: { default: '#ffffff', transform: transformColor },
  outsideColor: { default: '#0d1f45', transform: transformColor },
  fogColor: { default: C.night, transform: transformColor },
  glassColor: { default: '#bfefff', transform: transformColor },
  ballColor: { default: C.lime, transform: transformColor },
  teamA: { default: C.orange, transform: transformColor },
  teamB: { default: '#f4f7ff', transform: transformColor },
};
for (let i = 0; i < TRAIL; i++) { courtProps[`t${i}x`] = num(0); courtProps[`t${i}y`] = num(1); courtProps[`t${i}z`] = num(5); }
const trailArray = Array.from({ length: TRAIL }, (_, i) => `vec3f(t${i}x, t${i}y, t${i}z)`).join(', ');

const PadelCourt = defineShader({
  name: 'PadelCourt',
  props: courtProps,
  paint: wgsl`
    let LIGHT = normalize(vec3f(0.35, 1.0, -0.45));
    let CAM = vec3f(camX, camY, camZ);
    let fw = normalize(vec3f(tgtX, tgtY, tgtZ) - CAM);
    let rt = normalize(cross(vec3f(0.0, 1.0, 0.0), fw));
    let up = cross(fw, rt);
    let sp = (uv - vec2f(0.5, 0.5)) * vec2f(aspect, -1.0);
    let rd = normalize(fw * focal + rt * sp.x + up * sp.y);
    let pix = 1.0 / (max(viewport.y, 1.0) * focal);
    let BALL = vec3f(ballX, ballY, ballZ);

    var col = vec3f(0.0);
    var alpha = 0.0;
    var tOp = 1e9;

    // ---- floor: court surface, lines, floodlight pool, shadows ----
    var pl = array<vec2f, 4>(vec2f(p0x, p0z), vec2f(p1x, p1z), vec2f(p2x, p2z), vec2f(p3x, p3z));
    if (rd.y < -0.0001) {
      let tf = -CAM.y / rd.y;
      let P = CAM + rd * tf;
      let aa = tf * pix / max(-rd.y, 0.05) * 1.3;
      let inCourt = step(abs(P.x), 5.0) * step(0.0, P.z) * step(P.z, 20.0);
      let cell = floor(P.xz * 28.0);
      let n = fract(sin(dot(cell, vec2f(12.9898, 78.233))) * 43758.5453);
      var fc = mix(outsideColor.rgb, courtColor.rgb * (0.9 + 0.14 * n), inCourt);
      let hw = 0.05;
      let inX = step(abs(P.x), 5.0 + hw);
      let inZ = step(-hw, P.z) * step(P.z, 20.0 + hw);
      let inS = step(3.05 - hw, P.z) * step(P.z, 16.95 + hw);
      var ld = mix(1e3, abs(abs(P.x) - 5.0), inZ);
      ld = min(ld, mix(1e3, min(abs(P.z), abs(P.z - 20.0)), inX));
      ld = min(ld, mix(1e3, min(abs(P.z - 3.05), abs(P.z - 16.95)), inX));
      ld = min(ld, mix(1e3, abs(P.x), inS));
      fc = mix(fc, lineColor.rgb, (1.0 - smoothstep(hw - aa, hw + aa, ld)) * 0.95);
      let pool = exp(-pow(length((P.xz - vec2f(0.0, 10.0)) * vec2f(1.5, 1.0)) / 13.0, 2.0));
      fc = fc * (0.3 + 0.95 * pool);
      let bd = length(P.xz - BALL.xz);
      let sr = 0.2 + BALL.y * 0.1;
      var sh = ballOn * 0.6 * (1.0 - smoothstep(0.0, sr, bd)) / (1.0 + BALL.y * 0.45);
      for (var i = 0; i < 4; i++) {
        let pd = length((P.xz - pl[i]) * vec2f(1.0, 0.7));
        sh = max(sh, playersOn * 0.45 * (1.0 - smoothstep(0.1, 0.55, pd)));
      }
      fc = fc * (1.0 - sh);
      let edge = max(max(abs(P.x) - 8.0, -P.z - 4.0), P.z - 24.0);
      alpha = (1.0 - smoothstep(0.0, 6.0, edge)) * (1.0 - smoothstep(40.0, 80.0, tf));
      col = mix(fc, fogColor.rgb, clamp((tf - 16.0) / 50.0, 0.0, 0.6));
      tOp = tf;
    }

    // ---- players: capsule body + head ----
    for (var i = 0; i < 4; i++) {
      if (playersOn < 0.5) { break; }
      let pa = vec3f(pl[i].x, 0.32, pl[i].y);
      let pb = vec3f(pl[i].x, 1.42, pl[i].y);
      let r = 0.24;
      let ba = pb - pa;
      let oa = CAM - pa;
      let baba = dot(ba, ba);
      let bard = dot(ba, rd);
      let baoa = dot(ba, oa);
      let qa = baba - bard * bard;
      let qb = baba * dot(rd, oa) - baoa * bard;
      let qc = baba * dot(oa, oa) - baoa * baoa - r * r * baba;
      let qh = qb * qb - qa * qc;
      var tc = 1e9;
      if (qh >= 0.0) {
        let t0 = (-qb - sqrt(qh)) / qa;
        let yy = baoa + t0 * bard;
        if (yy > 0.0 && yy < baba) { tc = t0; }
        else {
          let oc = select(CAM - pb, oa, yy <= 0.0);
          let b2 = dot(rd, oc);
          let h2 = b2 * b2 - (dot(oc, oc) - r * r);
          if (h2 > 0.0) { tc = -b2 - sqrt(h2); }
        }
      }
      let hc = vec3f(pl[i].x, 1.84, pl[i].y);
      let oh = CAM - hc;
      let hb = dot(oh, rd);
      let hh = hb * hb - (dot(oh, oh) - 0.15 * 0.15);
      var th = 1e9;
      if (hh > 0.0) { th = -hb - sqrt(hh); }
      let team = select(teamB.rgb, teamA.rgb, i < 2);
      if (tc > 0.0 && tc < tOp && tc <= th) {
        let P = CAM + rd * tc;
        let q = pa + clamp(dot(P - pa, ba) / baba, 0.0, 1.0) * ba;
        let N = normalize(P - q);
        let dif = 0.3 + 0.7 * max(dot(N, LIGHT), 0.0);
        let legs = step(P.y, 0.72);
        var pc = mix(team, vec3f(0.03, 0.05, 0.1), legs * 0.85) * dif;
        pc += pow(1.0 - max(dot(N, -rd), 0.0), 3.0) * 0.3 * glassColor.rgb;
        col = pc; alpha = 1.0; tOp = tc;
      }
      if (th > 0.0 && th < tOp) {
        let P = CAM + rd * th;
        let N = normalize(P - hc);
        col = vec3f(0.55, 0.32, 0.2) * (0.3 + 0.7 * max(dot(N, LIGHT), 0.0));
        alpha = 1.0; tOp = th;
      }
    }

    // ---- ball ----
    if (ballOn > 0.5) {
      let oc = CAM - BALL;
      let b = dot(oc, rd);
      let h = b * b - (dot(oc, oc) - ballR * ballR);
      if (h > 0.0) {
        let tb = -b - sqrt(h);
        if (tb > 0.0 && tb < tOp) {
          let P = CAM + rd * tb;
          let N = normalize(P - BALL);
          let dif = 0.35 + 0.8 * max(dot(N, LIGHT), 0.0);
          let ang = atan2(N.z, N.x);
          let seam = 1.0 - smoothstep(0.05, 0.12, abs(N.y - 0.55 * sin(2.0 * ang)));
          var bc = mix(ballColor.rgb, vec3f(1.0), seam * 0.8) * dif;
          bc += pow(1.0 - max(dot(N, -rd), 0.0), 2.0) * 0.3;
          bc += pow(max(dot(reflect(rd, N), LIGHT), 0.0), 24.0) * 0.5;
          col = bc; alpha = 1.0; tOp = tb;
        }
      }
    }

    // ---- see-through surfaces: back walls, side walls, net (composited far to near) ----
    var tl = array<f32, 5>(1e9, 1e9, 1e9, 1e9, 1e9);
    var cl = array<vec4f, 5>(vec4f(0.0), vec4f(0.0), vec4f(0.0), vec4f(0.0), vec4f(0.0));
    for (var i = 0; i < 5; i++) {
      var t = -1.0;
      var N = vec3f(0.0, 0.0, 1.0);
      if (i == 0 || i == 1 || i == 4) {
        let zw = select(select(0.0, 20.0, i == 1), 10.0, i == 4);
        if (abs(rd.z) > 1e-5) { t = (zw - CAM.z) / rd.z; }
      } else {
        let xw = select(-5.0, 5.0, i == 3);
        N = vec3f(1.0, 0.0, 0.0);
        if (abs(rd.x) > 1e-5) { t = (xw - CAM.x) / rd.x; }
      }
      if (t <= 0.0 || t >= tOp) { continue; }
      let P = CAM + rd * t;
      let cosI = max(abs(dot(rd, N)), 0.12);
      let aa = t * pix * 1.5 / cosI;
      var c = vec4f(0.0);
      if (i == 4) {
        if (abs(P.x) <= 5.1 && P.y >= 0.0 && P.y <= 0.9) {
          let g = 0.09;
          let wx = abs(fract(P.x / g) - 0.5) * g;
          let wy = abs(fract(P.y / g) - 0.5) * g;
          let wire = max(1.0 - smoothstep(0.004, 0.006 + aa, wx), 1.0 - smoothstep(0.004, 0.006 + aa, wy));
          let wa = mix(0.3, 0.25 + 0.5 * wire, clamp(0.015 / aa, 0.0, 1.0));
          let band = step(0.81, P.y);
          let post = step(5.0, abs(P.x));
          c = vec4f(mix(vec3f(0.02, 0.03, 0.06), lineColor.rgb * 0.92, band), max(max(wa, band), post * 0.95));
          c = vec4f(mix(c.rgb, vec3f(0.08, 0.1, 0.14), post), c.a);
        }
      } else {
        let along = select(P.z, P.x, i < 2);
        let inRange = select(step(0.0, P.z) * step(P.z, 20.0), step(abs(P.x), 5.0), i < 2);
        if (inRange > 0.5 && P.y >= 0.0 && P.y <= 4.0) {
          let ends = i < 2 || P.z < 4.0 || P.z > 16.0;
          let isGlass = P.y < 3.0 && ends;
          let joint = abs(fract((along + 1.0) / 2.0) - 0.5) * 2.0;
          let post = 1.0 - smoothstep(0.03, 0.05 + aa, joint);
          if (isGlass) {
            let fres = pow(1.0 - cosI, 4.0);
            let topEdge = 1.0 - smoothstep(0.02, 0.05 + aa, abs(P.y - 3.0));
            let streak = exp(-pow((fract(along * 0.23 + P.y * 0.08) - 0.5) / 0.08, 2.0)) * 0.06;
            let ga = 0.05 + 0.4 * fres + streak + topEdge * 0.55 + post * 0.35;
            c = vec4f(mix(glassColor.rgb, vec3f(1.0), topEdge * 0.6), clamp(ga, 0.0, 0.85));
          } else if (P.y < 3.0 || (i < 2 || P.z < 2.0 || P.z > 18.0)) {
            let g = 0.16;
            let wx = abs(fract(along / g + P.y / g) - 0.5) * g;
            let wy = abs(fract(along / g - P.y / g) - 0.5) * g;
            let wire = max(1.0 - smoothstep(0.006, 0.009 + aa, wx), 1.0 - smoothstep(0.006, 0.009 + aa, wy));
            let wa = mix(0.16, 0.12 + 0.45 * wire, clamp(0.02 / aa, 0.0, 1.0));
            let topRail = 1.0 - smoothstep(0.03, 0.06 + aa, abs(P.y - select(3.0, 4.0, P.y > 3.0 || i < 2)));
            c = vec4f(vec3f(0.06, 0.08, 0.12) + topRail * 0.25, clamp(wa + post * 0.7 + topRail * 0.6, 0.0, 0.92));
          }
        }
      }
      tl[i] = t; cl[i] = c;
    }
    var pc = col * alpha;
    var used = array<bool, 5>(false, false, false, false, false);
    for (var k = 0; k < 5; k++) {
      var best = -1;
      var bt = -1.0;
      for (var j = 0; j < 5; j++) {
        if (!used[j] && tl[j] < 1e8 && tl[j] > bt) { bt = tl[j]; best = j; }
      }
      if (best < 0) { break; }
      used[best] = true;
      let c = cl[best];
      pc = c.rgb * c.a + pc * (1.0 - c.a);
      alpha = c.a + alpha * (1.0 - c.a);
    }
    col = select(vec3f(0.0), pc / max(alpha, 1e-4), alpha > 1e-4);

    // ---- glows: ball halo, trail, tap pulse ----
    var glow = 0.0;
    let toB = BALL - CAM;
    let zb = dot(toB, rd);
    if (ballOn > 0.5 && zb > 0.0) {
      let ang = length(cross(rd, toB)) / zb;
      glow = exp(-pow(ang / (ballR / zb * 3.2), 2.0)) * 0.55;
    }
    var tr = array<vec3f, ${TRAIL}>(${trailArray});
    for (var i = 0; i < ${TRAIL - 1}; i++) {
      let a = tr[i] - CAM;
      let b = tr[i + 1] - CAM;
      let za = dot(a, fw);
      let zz = dot(b, fw);
      if (za > 0.3 && zz > 0.3 && trailOn > 0.0) {
        let sa = vec2f(dot(a, rt), dot(a, up)) / za * focal;
        let sb = vec2f(dot(b, rt), dot(b, up)) / zz * focal;
        let pa = sp - sa;
        let ab = sb - sa;
        let hh = clamp(dot(pa, ab) / max(dot(ab, ab), 1e-7), 0.0, 1.0);
        let d = length(pa - ab * hh);
        let w = trailWidth * focal / mix(za, zz, hh);
        let fade = 1.0 - (f32(i) + hh) / ${TRAIL - 1}.0;
        glow = max(glow, exp(-pow(d / w, 2.0)) * fade * trailOn);
      }
    }
    let pd = length((uv - vec2f(pulseX, pulseY)) * vec2f(aspect, 1.0));
    glow = max(glow, exp(-pow((pd - pulseR) / 0.014, 2.0)) * pulseA);
    col = col * (1.0 - glow * 0.5) + ballColor.rgb * glow;
    alpha = max(alpha, glow);
    return vec4f(col, clamp(alpha, 0.0, 1.0));
  `,
});

/* TopCourt: a top-down court behind "How it works". The box you point at lights up, like the
 * app's "where to stand" puzzles. Reads the engine's pointer, which follows mouse and touch. */
const TopCourt = defineShader({
  name: 'TopCourt',
  props: {
    lineColor: { default: C.navy, transform: transformColor },
    zoneColor: { default: C.lime, transform: transformColor },
    markerColor: { default: C.lime, transform: transformColor },
    scale: num(0.9),
    offsetY: num(0.08),
  },
  paint: wgsl`
    let s = min(aspect * scale / 20.0, scale * 0.86 / 10.0);
    let toCourt = vec2f(10.0, 0.0);
    let P = (uv - vec2f(0.5, 0.5 + offsetY)) * vec2f(aspect, 1.0) / s + toCourt;
    let Q = (pointer - vec2f(0.5, 0.5 + offsetY)) * vec2f(aspect, 1.0) / s + toCourt;
    let aa = 1.4 / (max(viewport.y, 1.0) * s);
    let inC = step(0.0, P.x) * step(P.x, 20.0) * step(abs(P.y), 5.0);
    let qIn = step(0.0, Q.x) * step(Q.x, 20.0) * step(abs(Q.y), 5.0);

    let hw = 0.06;
    var ld = 1e3;
    ld = min(ld, mix(1e3, min(abs(P.x), abs(P.x - 20.0)), step(abs(P.y), 5.0 + hw)));
    ld = min(ld, mix(1e3, abs(abs(P.y) - 5.0), step(-hw, P.x) * step(P.x, 20.0 + hw)));
    ld = min(ld, mix(1e3, min(abs(P.x - 3.05), abs(P.x - 16.95)), step(abs(P.y), 5.0)));
    ld = min(ld, mix(1e3, abs(P.y), step(3.05, P.x) * step(P.x, 16.95)));
    let lines = 1.0 - smoothstep(hw - aa, hw + aa, ld);
    let netD = abs(P.x - 10.0);
    let dash = step(0.5, fract(P.y * 1.2));
    let net = (1.0 - smoothstep(0.09 - aa, 0.09 + aa, netD)) * step(abs(P.y), 5.4) * (0.55 + 0.45 * dash);

    // zone ids: half (near/far), depth (back/front of the service line), side (left/right)
    let zp = vec3f(step(10.0, P.x), step(3.05, P.x) * step(P.x, 16.95), step(0.0, P.y));
    let zq = vec3f(step(10.0, Q.x), step(3.05, Q.x) * step(Q.x, 16.95), step(0.0, Q.y));
    let same = step(dot(abs(zp - zq), vec3f(1.0)), 0.01);
    let zone = same * qIn * inC;

    let md = length(P - Q);
    let marker = 1.0 - smoothstep(0.55 - aa, 0.55 + aa, md);
    let ring = (1.0 - smoothstep(0.05, 0.05 + aa * 2.0, abs(md - 0.72))) * qIn;
    let reachA = atan2(P.y - Q.y, P.x - Q.x);
    let reach = (1.0 - smoothstep(0.03, 0.03 + aa * 2.0, abs(md - 2.2))) * step(0.5, fract(reachA * 4.0)) * qIn;

    var c = lineColor.rgb;
    var a = inC * 0.035 + lines * 0.22 + net * 0.35;
    c = mix(c, zoneColor.rgb, zone);
    a = max(a, zone * (0.3 + 0.25 * (1.0 - smoothstep(0.0, 6.0, md))));
    c = mix(c, lineColor.rgb, ring + reach * 0.7);
    a = max(a, ring * 0.9 + reach * 0.35);
    c = mix(c, markerColor.rgb, marker * qIn);
    a = max(a, marker * qIn);
    let core = 1.0 - smoothstep(0.16 - aa, 0.16 + aa, md);
    c = mix(c, lineColor.rgb, core * qIn);
    return vec4f(c, clamp(a, 0.0, 1.0));
  `,
});

/* BallFelt: the lime section as the surface of a padel ball: fuzzy felt and the curved seam.
 * The seam bends toward the pointer and the felt brightens where you brush it. */
const BallFelt = defineShader({
  name: 'BallFelt',
  animatedTime: { speed: 'speed' },
  props: {
    feltA: { default: C.lime, transform: transformColor },
    feltB: { default: C.limeDeep, transform: transformColor },
    seamColor: { default: C.cream, transform: transformColor },
    speed: num(1),
  },
  paint: wgsl`
    let q = uv * vec2f(aspect, 1.0);
    let pq = pointer * vec2f(aspect, 1.0);
    var fz = 0.0;
    var amp = 0.55;
    var fr = 9.0;
    for (var o = 0; o < 3; o++) {
      let g = q * fr + vec2f(f32(o) * 17.3, time * 0.02);
      let i0 = floor(g);
      let f = fract(g);
      let u2 = f * f * (3.0 - 2.0 * f);
      let h00 = fract(sin(dot(i0, vec2f(127.1, 311.7))) * 43758.5453);
      let h10 = fract(sin(dot(i0 + vec2f(1.0, 0.0), vec2f(127.1, 311.7))) * 43758.5453);
      let h01 = fract(sin(dot(i0 + vec2f(0.0, 1.0), vec2f(127.1, 311.7))) * 43758.5453);
      let h11 = fract(sin(dot(i0 + vec2f(1.0, 1.0), vec2f(127.1, 311.7))) * 43758.5453);
      fz += mix(mix(h00, h10, u2.x), mix(h01, h11, u2.x), u2.y) * amp;
      amp *= 0.5;
      fr *= 6.0;
    }
    let grain = fract(sin(dot(floor(q * 900.0), vec2f(12.9898, 78.233))) * 43758.5453);
    let pd = length(q - pq);
    let brush = exp(-pd * pd / 0.03);
    var c = mix(feltB.rgb, feltA.rgb, clamp(fz * 1.1 + 0.15, 0.0, 1.0));
    c = c * (0.94 + 0.08 * grain) + brush * 0.07;

    // two seams that wind across the section like the seam of a ball
    var seam = 0.0;
    for (var k = 0; k < 2; k++) {
      let ph = f32(k) * 3.1416;
      let amp2 = 0.34;
      let fq = 2.2 / max(aspect, 0.6);
      let x = q.x;
      let base = select(0.18, 0.86, k == 1);
      var y = base + amp2 * sin(x * fq + ph + time * 0.04) * select(1.0, -1.0, k == 1) * 0.55;
      y += (pq.y - y) * exp(-pow((x - pq.x) / 0.35, 2.0)) * 0.22;
      let dy = amp2 * 0.55 * fq * cos(x * fq + ph + time * 0.04);
      let d = abs(q.y - y) / sqrt(1.0 + dy * dy) + (fz - 0.5) * 0.012;
      seam = max(seam, 1.0 - smoothstep(0.012, 0.03, d));
    }
    c = mix(c, seamColor.rgb, seam * 0.85);
    return vec4f(c, 1.0);
  `,
});

const customComponents = [PadelCourt, TopCourt, BallFelt];

/* ------------------------------------------------------------------------------------------------
 * Rally physics. Metres and seconds, court from z=0 (near baseline) to z=20 (far baseline).
 * Balls rebound off the glass, which is what makes padel padel.
 * ---------------------------------------------------------------------------------------------- */
const G = 9.81, R = 0.16;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// Each shot for the near team (hitting toward z=20). Far-team shots mirror z.
export const SHOTS = {
  serve:    { name: 'Serve', note: 'Underhand, diagonal into the service box', T: 1.0, tz: 14.2, tx: null },
  drive:    { name: 'Drive', note: 'Low and safe over the net', T: 0.95, tz: [15.5, 18], tx: [-3, 3] },
  lob:      { name: 'Lob', note: 'Over the net players, deep to the glass', T: 2.2, tz: 18.6, tx: [-2.5, 2.5] },
  chiquita: { name: 'Chiquita', note: 'Soft and low, at their feet', T: 0.95, tz: 12.6, tx: [-3, 3] },
  bandeja:  { name: 'Bandeja', note: 'Sliced overhead that keeps the net', T: 1.05, tz: 17.5, tx: [-2, 2], rest: 0.5, damp: 0.7 },
  vibora:   { name: 'Víbora', note: 'Side spin into the side glass', T: 0.9, tz: 17.8, tx: 'side', rest: 0.45, damp: 0.85 },
  bajada:   { name: 'Bajada', note: 'Attacked on the way down off the glass', T: 0.72, tz: 16.5, tx: [-3, 3] },
  smash:    { name: 'Smash · por 4', note: 'Bounces up and out over the back fence', T: 0.32, tz: 12.6, tx: [-1.5, 1.5], rest: 1.18, damp: 0.6 },
};

class Rally {
  constructor() { this.p = [0, 1, 1]; this.v = [0, 0, 0]; this.trail = []; this.reset(); }
  reset() {
    this.bounces = 0; this.glass = 0; this.hitter = 'B'; this.plan = null; this.over = false; this.rest = 0.72; this.damp = 0.86;
    this.out = false; this.apex = 0; this.lastShot = null; this.shotCount = 0;
  }
  launch(team, key, from) {
    const s = SHOTS[key];
    if (from) this.p = [...from];
    const sign = team === 'A' ? 1 : -1;
    let tx = typeof s.tx === 'object' && s.tx ? rand(s.tx[0], s.tx[1]) : s.tx === 'side' ? (Math.random() < 0.5 ? -4.3 : 4.3) : 0;
    if (key === 'serve') tx = -Math.sign(this.p[0] || 1) * 2.5;
    const tz = team === 'A' ? (Array.isArray(s.tz) ? rand(...s.tz) : s.tz) : 20 - (Array.isArray(s.tz) ? rand(...s.tz) : s.tz);
    const T = s.T;
    this.v = [(tx - this.p[0]) / T, (R - this.p[1] + 0.5 * G * T * T) / T, (tz - this.p[2]) / T];
    this.hitter = team; this.bounces = 0; this.glass = 0; this.rest = s.rest ?? 0.72; this.damp = s.damp ?? 0.86;
    this.lastShot = key; this.shotCount++; this.apex = this.p[1]; this.out = false; this.sign = sign;
    this.speed = Math.hypot(...this.v) * 3.6;
    return s;
  }
  step(dt) {
    const p = this.p, v = this.v;
    v[1] -= G * dt;
    p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt;
    if (this.bounces === 0) this.apex = Math.max(this.apex, p[1]);
    let event = null;
    if (p[1] < R && v[1] < 0) {
      p[1] = R; v[1] = -v[1] * this.rest; v[0] *= this.damp; v[2] *= this.damp;
      this.rest = 0.72; this.damp = 0.86; this.bounces++; event = 'bounce';
    }
    // back walls: glass to 3 m, mesh to 4 m, out above
    for (const [wall, dir] of [[20, 1], [0, -1]]) {
      if ((dir > 0 ? p[2] > wall - R : p[2] < wall + R) && v[2] * dir > 0) {
        if (p[1] < 3) { p[2] = wall - dir * R; v[2] *= -0.7; this.glass++; event = 'glass'; }
        else if (p[1] < 4) { p[2] = wall - dir * R; v[2] *= -0.3; }
        else { this.out = true; }
      }
    }
    // side walls: glass near the ends, mesh in the middle
    if (Math.abs(p[0]) > 5 - R && v[0] * p[0] > 0 && p[1] < 3) {
      p[0] = Math.sign(p[0]) * (5 - R);
      const isGlass = p[2] < 4 || p[2] > 16;
      v[0] *= isGlass ? -0.65 : -0.35;
      if (isGlass) { this.glass++; event = 'glass'; }
    }
    if (p[1] < -1 || Math.abs(p[0]) > 10 || p[2] < -8 || p[2] > 28) this.out = true;
    return event;
  }
  onSide(team) { return team === 'A' ? this.p[2] < 10 : this.p[2] > 10; }
  pushTrail(maxLen) { this.trail.unshift([...this.p]); if (this.trail.length > maxLen) this.trail.length = maxLen; }
  fillTrail(n) { this.trail = Array.from({ length: n }, () => [...this.p]); }
}

const trailProps = (trail) => {
  const o = {};
  for (let i = 0; i < TRAIL; i++) { const t = trail[Math.min(i, trail.length - 1)] || [0, -5, 0]; o[`t${i}x`] = t[0]; o[`t${i}y`] = t[1]; o[`t${i}z`] = t[2]; }
  return o;
};

/* Pointer tracking shared by the scenes: window-relative, smoothed, mouse and touch. */
const pointer = { x: 0.5, y: 0.5, sx: 0.5, sy: 0.5, active: false };
const setPointer = (x, y) => { pointer.x = x / innerWidth; pointer.y = y / innerHeight; pointer.active = true; };
addEventListener('pointermove', (e) => setPointer(e.clientX, e.clientY), { passive: true });
addEventListener('touchmove', (e) => { const t = e.touches[0]; if (t) setPointer(t.clientX, t.clientY); }, { passive: true });
addEventListener('touchstart', (e) => { const t = e.touches[0]; if (t) setPointer(t.clientX, t.clientY); }, { passive: true });

const visible = new WeakMap();
const vio = new IntersectionObserver((es) => es.forEach((e) => visible.set(e.target, e.isIntersecting)), { rootMargin: '100px' });
const watch = (el) => { visible.set(el, true); vio.observe(el); return () => visible.get(el); };

/* Build a scene only when its section comes within about a screen of the viewport, so the first load compiles the hero alone. */
const near = (el, margin = '90% 0px') => new Promise((resolve) => {
  const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); resolve(); } }, { rootMargin: margin });
  io.observe(el);
});

/* ------------------------------------------------------------------------------------------------
 * Hero: night atmosphere. A padel ball follows the pointer with a little lag, and the surface
 * ripples where you move or touch.
 * ---------------------------------------------------------------------------------------------- */
async function hero() {
  const section = document.querySelector('.hero');
  const canvas = document.getElementById('fx-hero');
  const home = { x: .5, y: .8 };
  const shader = await createShader(canvas, {
    components: [
      { type: 'MeshGradient', props: { stops: [
          { color: C.night, position: 0 }, { color: C.navy, position: .3 }, { color: C.court, position: .62 },
          { color: '#123a9c', position: .82 }, { color: C.night, position: 1 } ],
        colorSpace: 'oklab', count: 6, smoothness: 2.4, swirl: .25, drift: .6, speed: .35 } },
      { type: 'Perspective', props: { tilt: 62, fov: 70, zoom: 1.4, center: { x: .5, y: 1 }, offset: { x: .5, y: .62 }, opacity: .16 }, children: [
        { type: 'Grid', props: { color: C.sky, cells: 9, thickness: 1.2, softness: .25 } },
      ] },
      { type: 'Godrays', props: { center: { x: .78, y: -.15 }, density: .25, intensity: .55, spotty: .3, speed: .25, rayColor: C.sky, blendMode: 'screen', opacity: .45 } },
      { type: 'Godrays', props: { center: { x: .12, y: -.2 }, density: .2, intensity: .45, spotty: .2, speed: .2, rayColor: '#7aa7ff', blendMode: 'screen', opacity: .3 } },
      { type: 'Plastic', id: 'ball', props: { visible: !isNarrow, center: home, colorA: '#ecff7a', colorB: C.limeDeep, gradientAngle: 135,
        roughness: .38, reflectivity: .9, crumple: .12, crumpleScale: 4, thickness: .6, rim: .5, rimColor: C.sky, lightAngle: 300, speed: .6,
        shape: { type: 'sphere3D', radius: .06 } } },
      { type: 'CursorRipples', props: { intensity: 4, decay: 9, radius: .35, chromaticSplit: .8 } },
      { type: 'FilmGrain', props: { strength: .22, bias: 2, animated: true } },
    ],
  }, { components: customComponents });
  if (isNarrow) return;

  // Spring the ball toward the pointer while it is over the hero; it drifts home when it leaves.
  const onScreen = watch(section);
  let over = false, tx = home.x, ty = home.y;
  const b = { x: home.x, y: home.y, vx: 0, vy: 0 };
  section.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    over = true; tx = (e.clientX - r.left) / r.width; ty = (e.clientY - r.top) / r.height;
  });
  section.addEventListener('pointerleave', () => { over = false; });
  let last = performance.now();
  const loop = (now) => {
    requestAnimationFrame(loop);
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    if (!onScreen()) return;
    const gx = over ? tx : home.x, gy = over ? ty : home.y;
    b.vx += ((gx - b.x) * 40 - b.vx * 9) * dt; b.vy += ((gy - b.y) * 40 - b.vy * 9) * dt;
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (Math.abs(gx - b.x) + Math.abs(gy - b.y) + Math.abs(b.vx) + Math.abs(b.vy) > 1e-4) shader.update('ball', { center: { x: b.x, y: b.y } });
  };
  requestAnimationFrame(loop);
}

/* ------------------------------------------------------------------------------------------------
 * Shot Lab: pick a shot and watch its shape. Drag (or move the mouse) to orbit the court.
 * ---------------------------------------------------------------------------------------------- */
const LAB = {
  drive:    { from: [1.5, 1.0, 2.2], far: 16.5 },
  lob:      { from: [1.2, 0.9, 1.6], far: 12.8 },
  bandeja:  { from: [1.4, 2.3, 6.8], far: 16.5 },
  vibora:   { from: [1.4, 2.4, 6.8], far: 16.5 },
  chiquita: { from: [1.2, 0.8, 2.0], far: 12.8 },
  bajada:   { from: [-1.0, 1.0, 17], far: 13, incoming: true },
  smash:    { from: [0.6, 2.7, 6.6], far: 16.5 },
};
const LAB_COPY = {
  drive: 'The basic shot from the back: low over the net, deep, safe.',
  lob: 'Lift it over the players at the net and deep. They turn and run, you take the net.',
  bandeja: 'A sliced overhead from mid-court. You keep the net, and the ball dies off the glass instead of sitting up.',
  vibora: 'The bandeja with more slice and side spin, aimed into the side glass so it stays low.',
  chiquita: 'Soft and low at the feet of the net players. They have to volley up, and you move in.',
  bajada: 'A deep ball comes off your back glass high. Wait for it, then attack it on the way down.',
  smash: 'A flat smash that bounces high enough to fly out over the back fence. Point over.',
};

async function lab() {
  const section = document.getElementById('lab');
  await near(section);
  const stage = section.querySelector('.lab-stage');
  const canvas = document.getElementById('fx-lab');
  const shader = await createShader(canvas, {
    components: [
      { type: 'MeshGradient', props: { stops: [
          { color: C.night, position: 0 }, { color: '#0b2a6b', position: .5 }, { color: C.night, position: 1 } ],
        colorSpace: 'oklab', count: 4, speed: .25 } },
      { type: 'Godrays', props: { center: { x: .5, y: -.25 }, density: .3, intensity: .5, spotty: .3, speed: .2, rayColor: C.sky, blendMode: 'screen', opacity: .3 } },
      { type: 'PadelCourt', id: 'lab', props: { trailWidth: .09, ballR: .2 } },
      { type: 'Vignette', props: { color: C.night, radius: .75, falloff: .6, intensity: .6 } },
    ],
  }, { components: customComponents });

  const chips = [...section.querySelectorAll('[data-shot]')];
  const nameEl = section.querySelector('.lab-name'), copyEl = section.querySelector('.lab-copy');
  const apexEl = section.querySelector('[data-stat=apex]'), speedEl = section.querySelector('[data-stat=speed]');
  const rally = new Rally();
  const players = [[1.9, 2], [-2.4, 3], [-2, 16.5], [2, 16.5]];
  let current = 'lob', phase = 'idle', timer = 0, userPicked = false, autoTimer = 0, trailClock = 0;
  let orbit = isNarrow ? 0.3 : 0.35, orbitTarget = orbit, lift = 0;
  const onScreen = watch(section);

  const play = (key) => {
    current = key;
    const cfg = LAB[key], s = SHOTS[key];
    chips.forEach((c) => c.setAttribute('aria-pressed', c.dataset.shot === key));
    nameEl.textContent = s.name; copyEl.textContent = LAB_COPY[key];
    rally.reset();
    players[0] = [cfg.from[0] + 0.45, cfg.incoming ? 2 : cfg.from[2]];
    players[2][1] = players[3][1] = cfg.far;
    if (cfg.incoming) {
      rally.p = [...cfg.from]; rally.fillTrail(TRAIL);
      rally.launch('B', 'lob'); rally.v = [(-0.8 - rally.p[0]) / 2.2, rally.v[1], (1.4 - rally.p[2]) / 2.2];
      phase = 'incoming';
    } else {
      rally.p = [...cfg.from]; rally.fillTrail(TRAIL);
      rally.launch('A', key); phase = 'flight';
      apexEl.textContent = '…'; speedEl.textContent = `${Math.round(rally.speed)} km/h`;
    }
    timer = 0; autoTimer = 0;
  };
  chips.forEach((c) => c.addEventListener('click', () => { userPicked = true; play(c.dataset.shot); }));

  // Orbit: horizontal drag (touch or mouse), or plain mouse movement over the stage.
  let drag = null;
  stage.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; drag = { x: e.clientX, o: orbitTarget }; stage.setPointerCapture?.(e.pointerId); });
  stage.addEventListener('pointermove', (e) => {
    const r = stage.getBoundingClientRect();
    if (drag) orbitTarget = Math.max(-1.45, Math.min(1.45, drag.o + (e.clientX - drag.x) / r.width * 2.6));
    else if (e.pointerType === 'mouse') { orbitTarget = ((e.clientX - r.left) / r.width - 0.5) * 1.6 + 0.2; lift = ((e.clientY - r.top) / r.height - 0.5); }
  });
  const end = () => { drag = null; };
  stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);

  play(current);
  let last = performance.now();
  const loop = (now) => {
    requestAnimationFrame(loop);
    const dtReal = Math.min((now - last) / 1000, 0.05); last = now;
    if (!onScreen()) return;
    const dt = dtReal * 0.75;
    timer += dtReal;

    if (phase === 'incoming' || phase === 'flight') {
      for (let k = 0; k < 3; k++) {
        rally.step(dt / 3);
        if (phase === 'incoming' && rally.bounces === 1 && rally.glass >= 1 && rally.v[1] < 0 && rally.p[1] < 1.5) {
          rally.launch('A', 'bajada'); phase = 'flight';
          speedEl.textContent = `${Math.round(rally.speed)} km/h`; apexEl.textContent = '…';
          players[0][0] = rally.p[0] + 0.45; players[0][1] = rally.p[2] - 0.3;
        }
        if (phase === 'flight' && (rally.out || rally.bounces >= 2 || timer > 6)) { phase = 'rest'; timer = 0; }
      }
      if (phase === 'flight' && rally.bounces >= 1 && apexEl.textContent === '…') apexEl.textContent = `${rally.apex.toFixed(1)} m`;
    } else if (phase === 'rest' && timer > 1.1) {
      if (apexEl.textContent === '…') apexEl.textContent = `${rally.apex.toFixed(1)} m`;
      autoTimer++;
      if (!userPicked) { const keys = Object.keys(LAB); play(keys[(keys.indexOf(current) + 1) % keys.length]); }
      else play(current);
    }
    trailClock += dt;
    if (trailClock > 0.16) { rally.pushTrail(TRAIL); trailClock = 0; }
    rally.trail[0] = [...rally.p];

    // far players shuffle toward the ball
    for (const i of [2, 3]) {
      const tx = (i === 2 ? -2 : 2) + Math.max(-1.5, Math.min(1.5, rally.p[0] * 0.4));
      players[i][0] += (tx - players[i][0]) * Math.min(dtReal * 2, 1);
    }
    orbit += (orbitTarget - orbit) * Math.min(dtReal * 4, 1);
    const Rr = narrow() ? 23 : 21, cx = 0, cz = 10;
    const ang = -Math.PI / 2 + orbit;  // orbit 0 = side view from the left
    shader.update('lab', {
      camX: cx + Math.cos(ang) * Rr, camZ: cz + Math.sin(ang) * Rr, camY: (narrow() ? 9 : 6) + lift * -3, tgtX: 0, tgtY: 2.1, tgtZ: 10, focal: narrow() ? 1.35 : 1.55,
      ballX: rally.p[0], ballY: rally.p[1], ballZ: rally.p[2], ballOn: phase === 'rest' && timer > 0.6 ? 0 : 1,
      p0x: players[0][0], p0z: players[0][1], p1x: players[1][0], p1z: players[1][1],
      p2x: players[2][0], p2z: players[2][1], p3x: players[3][0], p3z: players[3][1],
      ...trailProps(rally.trail),
    });
  };
  requestAnimationFrame(loop);
}

/* ------------------------------------------------------------------------------------------------
 * The rest of the page.
 * ---------------------------------------------------------------------------------------------- */
function staticScenes() {
  const scenes = {
    'fx-how': [
      { type: 'MeshGradient', props: { stops: [
          { color: '#f4fcff', position: 0 }, { color: C.sky, position: .35 }, { color: '#e9fbff', position: .6 },
          { color: '#effbc2', position: .85 }, { color: '#f4fcff', position: 1 } ],
        colorSpace: 'oklab', count: 5, smoothness: 3, drift: .5, speed: .3 } },
      { type: 'TopCourt', props: { scale: isNarrow ? 1.6 : .92, offsetY: isNarrow ? .02 : .1 } },
    ],
    'fx-path': [
      { type: 'SolidColor', props: { color: C.night } },
      { type: 'Aurora', props: { colorA: C.court, colorB: C.lime, colorC: C.sky, colorSpace: 'oklch', intensity: 85, curtainCount: 3,
        speed: 2.5, waviness: 70, rayDensity: 25, height: isNarrow ? 90 : 140, center: { x: .65, y: 0 }, opacity: isNarrow ? .55 : .95 } },
      { type: 'FloatingParticles', props: { particleColor: C.lime, count: isNarrow ? 120 : 300, particleSize: 1, softness: .6, speed: .1,
        angle: 90, angleVariance: 30, twinkle: .8, cursorStrength: .8, opacity: .5 } },
      { type: 'FilmGrain', props: { strength: .2, animated: true } },
    ],
    'fx-game': [
      { type: 'BallFelt', props: {} },
      { type: 'FilmGrain', props: { strength: .25, bias: 0 } },
    ],
    'fx-pro': [
      { type: 'MeshGradient', props: { stops: [
          { color: C.night, position: 0 }, { color: C.court, position: .45 }, { color: C.navy, position: .75 }, { color: C.night, position: 1 } ],
        colorSpace: 'oklab', count: 5, speed: .5, swirl: .4 } },
      { type: 'Godrays', props: { center: { x: 1, y: 0 }, density: .3, intensity: .5, spotty: .4, speed: .3, rayColor: C.lime, blendMode: 'screen', opacity: .22 } },
      { type: 'LiquidMetal', id: 'racket', props: {
        center: isNarrow ? { x: .86, y: .2 } : { x: .82, y: .5 }, scale: isNarrow ? .5 : .95, rotation: 24,
        lightColor: '#f3ffc4', darkColor: '#0a234f', turbulence: .55, ripple: 3, speed: .35, dispersion: .3, bevelWidth: .03,
        shape: { type: 'svg', svgUrl: new URL('assets/racket.svg', location.href).href } } },
      { type: 'FilmGrain', props: { strength: .2 } },
    ],
    'fx-cta': [
      { type: 'MeshGradient', props: { stops: [
          { color: C.night, position: 0 }, { color: C.navy, position: .4 }, { color: C.court, position: .75 }, { color: C.night, position: 1 } ],
        colorSpace: 'oklab', count: 5, speed: .3, swirl: -.3 } },
      { type: 'Godrays', props: { center: { x: .5, y: 1.2 }, density: .25, intensity: .5, spotty: .3, speed: .3, rayColor: C.sky, blendMode: 'screen', opacity: .18 } },
      { type: 'FloatingParticles', props: { particleColor: C.lime, count: isNarrow ? 180 : 500, particleSize: 1.1, softness: .6, speed: .15, angle: 90,
        angleVariance: 40, twinkle: .8, cursorStrength: .9, opacity: .55 } },
      { type: 'Vignette', props: { color: C.night, radius: .7, falloff: .7, intensity: .7 } },
      { type: 'FilmGrain', props: { strength: .2, animated: true } },
    ],
  };
  const made = {};
  for (const [id, components] of Object.entries(scenes)) {
    const canvas = document.getElementById(id);
    made[id] = near(canvas.closest('section') || canvas)
      .then(() => createShader(canvas, { components }, { components: customComponents }))
      .catch((err) => console.warn('[shaders]', id, err));
  }
  // The racket on the Pro card tilts toward the pointer.
  made['fx-pro'].then((shader) => {
    if (!shader) return;
    const card = document.querySelector('.plan.pro');
    let rot = 24, target = 24;
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      target = 24 + ((e.clientX - r.left) / r.width - 0.5) * 40 + ((e.clientY - r.top) / r.height - 0.5) * -14;
    });
    card.addEventListener('pointerleave', () => { target = 24; });
    const onScreen = watch(card);
    const tick = () => {
      requestAnimationFrame(tick);
      if (!onScreen() || Math.abs(target - rot) < 0.05) return;
      rot += (target - rot) * 0.12;
      shader.update('racket', { rotation: rot });
    };
    tick();
  });
}

for (const run of [hero, lab]) run().catch((err) => console.warn('[shaders]', run.name, err));
staticScenes();
