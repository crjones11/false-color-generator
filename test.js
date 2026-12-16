const F = require('./engine.js');
const assert = require('assert');
let n = 0; const ok = (c, msg) => { n++; assert.ok(c, msg); };
const near = (a, b, tol, msg) => ok(Math.abs(a - b) <= tol, `${msg}: got ${a}, want ${b} +/- ${tol}`);

// 1. Curves: round trip and published anchor points (18% grey, black)
for (const [k, c] of Object.entries(F.CURVES)) {
  for (const x of [-0.005, 0, 0.001, 0.004, 0.006, 0.0105, 0.012, 0.18, 1, 10, 50]) near(c.lin(c.enc(x)), x, 1e-6 * Math.max(1, Math.abs(x)), `${k} round trip at ${x}`);
  for (let i = 1; i < 200; i++) ok(c.enc(i / 50) > c.enc((i - 1) / 50), `${k} monotonic`);
}
near(F.CURVES.log3g10.enc(0.18) * 1023, 341.0, 0.1, 'Log3G10 18% grey');
near(F.CURVES.log3g10.enc(0) * 1023, 93.7, 0.1, 'Log3G10 black');
near(F.CURVES.logc3.enc(0.18), 0.391, 0.001, 'LogC3 18% grey');
near(F.CURVES.slog3.enc(0.18) * 1023, 420, 0.01, 'S-Log3 18% grey');
near(F.CURVES.slog3.enc(0) * 1023, 95, 0.01, 'S-Log3 black');
near(F.CURVES.logc4.enc(0.18), 0.2784, 0.0005, 'LogC4 18% grey');
near(F.CURVES.logc4.enc(0) * 1023, 95, 0.01, 'LogC4 black');
near(F.CURVES.bmdgen5.enc(0.18), 0.3836, 0.0005, 'BMD Gen5 18% grey');
// Manufacturer-published 0% / 18% / 90% code values (10-bit), within 0.6 CV
const pub = { vlog: [128, 433, 602], flog: [95, 470, 705], flog2: [95, 400, 570], dlog: [95, 408, 586], slog3: [95, 420, 598] };
for (const [k, v] of Object.entries(pub)) [0, 0.18, 0.9].forEach((x, i) => near(F.CURVES[k].enc(x) * 1023, v[i], 0.6, `${k} published ${x * 100}%`));
near(F.CURVES.clog3.enc(0.18) * 1023, 351, 0.6, 'Canon Log 3 18% (Canon HDR white paper)');
near(F.CURVES.clog2.enc(0.18) * 1023, 407, 0.6, 'Canon Log 2 18% (Canon HDR white paper)');
near(F.CURVES.nlog.enc(0.18) * 1023, 372, 0.6, 'N-Log 18% (Nikon: around 372)');
near(F.CURVES.kinelog3.enc(0.18), 0.392, 0.0006, 'KineLOG3 18%');
near(F.CURVES.kinelog3.enc(0.9), 0.572, 0.0006, 'KineLOG3 90%');
for (const ei of F.CURVES.logc3.eis) { const C = F.curveAt('logc3', ei); near(C.enc(0.18), 400 / 1023, 0.0006, `LogC3 EI ${ei} gray at 400`); near(C.lin(C.enc(3)), 3, 1e-9, `LogC3 EI ${ei} round trip`); }
ok(F.curveAt('logc3', 1600).enc(0.18 * 64) > F.curveAt('logc3', 800).enc(0.18 * 64) === false, 'LogC3: a higher EI puts the same highlight lower');
{ const a = { make: 'ARRI', model: 'Mini LF', curve: 'logc3', baseISO: 800, clipCV: 1000, greyCV: 400, floorKnown: false, isoList: [800, 3200], isoMode: 'clip', greyBand: 0.17, lutSize: 33 };
  ok(F.validate(a).some(e => /EI 160/.test(e)), 'LogC3 rejects EI 3200');
  for (const md of ['gray', 'none']) ok(F.validate(Object.assign({}, a, { isoList: [800], isoMode: md })).some(e => /bakes the EI/.test(e)), `LogC3 rejects isoMode ${md}`); a.isoList = [400, 800, 1600]; ok(F.validate(a).length === 0, 'LogC3 accepts 400-1600');
  const m4 = F.buildModel(a, 1600), m8 = F.buildModel(a, 800);
  near(m4.greyCV, 400, 0.5, 'LogC3 EI 1600 keeps gray at 400'); near(m4.over - m8.over, 1, 1e-9, 'LogC3 EI 1600 has one more stop over gray'); }

// 2. ZR profile, low circuit, against measurements from the frames
const zr = { make: 'Nikon', model: 'ZR', curve: 'log3g10', baseISO: 800, clipCV: 792, greyCV: 406, dr2: 10.2, dr1: 11.5, isoList: [800, 1600], isoShifts: true, greyBand: 1 / 6, pictureStops: 0, lutSize: 33, conservativeClip: true, inputLegal: false };
ok(F.validate(zr).length === 0, 'ZR profile valid');
const m800 = F.buildModel(zr, 800), m1600 = F.buildModel(zr, 1600);
near(m800.over, 5.65, 0.02, 'ISO 800 stops over grey');
near(m800.under2, 4.55, 0.02, 'ISO 800 stops under grey (SNR2)');
near(m800.floor2CV, 159.7, 0.3, 'ISO 800 SNR2 floor CV');
near(m800.floor1CV, 125.9, 0.3, 'ISO 800 SNR1 floor CV');
near(m1600.clipCV, 861.0, 0.2, 'ISO 1600 clip CV (frame max was 861.9)');
near(m1600.over, 6.65, 0.02, 'ISO 1600 stops over grey');
near(m1600.greyCV, 406, 1e-6, 'gray unchanged by ISO');
const zrHi = Object.assign({}, zr, { baseISO: 6400, greyCV: 399, dr2: 9.16, dr1: 10.9, isoList: [3200, 6400] });
near(F.buildModel(zrHi, 3200).clipCV, 723.0, 0.2, 'ISO 3200 clip CV (frame pile-up was 722.9)');
near(F.buildModel(zrHi, 6400).floor2CV, 200.8, 0.3, 'ISO 6400 SNR2 floor CV');

// 3. Zones: contiguous, ordered, whole stops
for (const m of [m800, m1600]) {
  for (let i = 1; i < m.zones.length; i++) near(m.zones[i].hiLin, m.zones[i - 1].loLin, 1e-12, 'zones contiguous');
  m.zones.filter(z => z.kind === 'hi' || z.kind === 'lo').forEach(z => near(Math.log2(z.hiLin / z.loLin), 1, 1e-9, 'zone is one stop wide'));
  ok(m.zones[0].kind === 'clip' && m.zones[m.zones.length - 1].kind === 'noise', 'ends are clip and noise');
}
ok(m800.nHi === 5 && m800.nLo === 4, `ISO 800 zone counts ${m800.nHi}/${m800.nLo}`);
// hand-calculated: one stop below clip 792 in Log3G10 = 723.0
near(m800.zones[1].loCV, 723.0, 0.2, 'first highlight edge');

{ const w = F.buildModel(Object.assign({}, zr, { pictureStops: 1 }), 800); ok(w.nHi === 4 && w.nLo === 3, `picture 1 stop: ${w.nHi}/${w.nLo}`);
  const mids = w.zones.filter(z => z.kind === 'mid'); ok(Math.log2(mids[0].hiLin / w.greyLin) >= 1 && Math.log2(w.greyLin / mids[1].loLin) >= 1, 'picture reaches at least one stop each side');
  ok(F.buildModel(Object.assign({}, zr, { pictureStops: undefined }), 800).nHi === 4, 'default picture zone is 1 stop'); }
// Color stops cap: at most N colored stops from clip and from the floor; the rest is picture
{ const v = { make: 'Sony', model: 'VENICE', curve: 'slog3', baseISO: 500, clipCV: 887, greyCV: 445, dr2: 13.0, dr1: 14.1, isoList: [500], isoMode: 'none', greyBand: 0.17, pictureStops: 1, lutSize: 33, conservativeClip: true };
  const all = F.buildModel(v, 500), c3 = F.buildModel(Object.assign({}, v, { colorStops: 3 }), 500), c0 = F.buildModel(Object.assign({}, v, { colorStops: 0 }), 500);
  ok(all.nHi === 4 && all.nLo === 6, `venice all colors ${all.nHi}/${all.nLo}`);
  ok(c3.nHi === 3 && c3.nLo === 3, `color stops 3: ${c3.nHi}/${c3.nLo}`);
  ok(c0.nHi === 0 && c0.nLo === 0 && c0.zones.some(z => z.kind === 'clip') && c0.zones.some(z => z.kind === 'noise'), 'color stops 0 keeps clip and noise');
  ok(Math.abs(c3.zones.find(z => z.kind === 'mid' && z.n === 0).hiLin - c3.clipLin / 8) < 1e-12, 'picture starts 3 stops under clip');
  ok(F.validate(Object.assign({}, v, { colorStops: 9 })).length > 0 && F.validate(Object.assign({}, v, { colorStops: 3 })).length === 0, 'color stops validated');
  const pr = F.makeReport(Object.assign({}, v, { colorStops: 3 }), [c3], {}); ok(/Color stops/.test(pr), 'report lists color stops'); }
// Gray band 0: no green zone, no green pixels, zones still tile without gaps
{ const v = { make: 'Sony', model: 'VENICE', curve: 'slog3', baseISO: 500, clipCV: 887, greyCV: 445, dr2: 13.0, dr1: 14.1, isoList: [500], isoMode: 'none', greyBand: 0, pictureStops: 1, lutSize: 33, conservativeClip: true };
  ok(F.validate(v).length === 0, 'gray band 0 is valid'); const m = F.buildModel(v, 500);
  ok(!m.zones.some(z => z.kind === 'grey'), 'no gray zone at band 0');
  const zs = m.zones.slice().sort((a, b) => a.loLin - b.loLin); ok(zs.every((z, i) => !i || Math.abs(z.loLin - zs[i - 1].hiLin) < 1e-12), 'zones tile at band 0');
  const g = F.CURVES.slog3.enc(m.greyLin), px = F.classify(m, g, g, g, 2); ok(!(px[0] === 0 && px[1] > 0.6 && px[2] > 0.2 && px[2] < 0.4), 'gray card pixel not green at band 0'); }
// 4. Classification
const C = F.CURVES.log3g10, e = l => C.enc(l), T = F.clipThreshold(m800, 1024, false);
const grey = v => F.classify(m800, v, v, v, T), same = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 1e-9);
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), P = F.PALETTE;
ok(same(grey(792.5 / 1023), rgb(P.clip)), 'at clip -> clip colour');
ok(same(grey(780 / 1023), rgb(P.hi[0])), 'just under clip -> first highlight zone');
ok(same(grey(e(m800.clipLin / 2.1)), rgb(P.hi[1])), '1.07 stops under clip -> second zone');
ok(same(grey(406 / 1023), rgb(P.grey)), 'metered grey -> green');
ok(same(grey(e(m800.greyLin * 1.2)), [e(m800.greyLin * 1.2), e(m800.greyLin * 1.2), e(m800.greyLin * 1.2)]), 'just above grey band -> picture passes through');
ok(same(grey(e(m800.floor2Lin * 1.5)), rgb(P.lo[0])), 'half a stop above floor -> first shadow zone');
ok(same(grey(e(m800.floor2Lin * 0.8)), rgb(P.caution)), 'between floors -> caution');
ok(same(grey(100 / 1023), rgb(P.noise)), 'below SNR1 floor -> noise');
// saturated red: red channel clipped, luma well below clip -> still flagged
ok(same(F.classify(m800, 0.78, 0.35, 0.30, T), rgb(P.clip)), 'one clipped channel -> clip colour');
ok(same(F.classify(m800, 0.76, 0.35, 0.30, T), rgb(P.hi[0])), 'one channel near clip -> highlight zone');

// 5. LUT text
const full = F.makeCube(m800, { size: 33, output: 'full', conservativeClip: true, title: 't' });
const legal = F.makeCube(m800, { size: 33, output: 'legal', conservativeClip: true, title: 't' });
const rows = s => s.split('\n').filter(l => /^[0-9.-]/.test(l)).map(l => l.split(' ').map(Number));
const rf = rows(full), rl = rows(legal);
ok(rf.length === 33 ** 3 && rl.length === 33 ** 3, 'row count');
let worst = 0; for (let i = 0; i < rf.length; i++) for (let k = 0; k < 3; k++) worst = Math.max(worst, Math.abs(rl[i][k] - (64 + 876 * rf[i][k]) / 1023));
ok(worst < 2e-6, `legal = 64/1023 + full*876/1023 (worst ${worst})`);
// R varies fastest: row 1 is (1/32, 0, 0)
const close = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 1e-6), T33 = F.clipThreshold(m800, 33, true);
ok(close(rf[12], F.classify(m800, 12 / 32, 0, 0, T33)) && close(rf[12 * 33], F.classify(m800, 0, 12 / 32, 0, T33)) && !close(rf[12], rf[12 * 33]), 'R varies fastest');
// conservative clip: threshold is the lattice point at or below 792 -> node 24 = CV 767.25
near(F.clipThreshold(m800, 33, true) * 1023, 767.25, 0.01, 'conservative clip node');
const node = i => rf[i * (33 * 33 + 33 + 1)];
ok(same(node(24), rgb(P.clip)) && !same(node(23), rgb(P.clip)), 'grey axis: node 24 red, node 23 not');
// legal (unexpanded) input: legal-coded clip (742.2) lands on the same decision as full 792
const mi = F.makeCube(m800, { size: 65, output: 'full', inputLegal: true, conservativeClip: false, title: 't' });
const ri = rows(mi), nodeI = i => ri[i * (65 * 65 + 65 + 1)];
const legalClipNode = Math.ceil(F.fullToLegalCV(792) / 1023 * 64);
ok(same(nodeI(legalClipNode), rgb(P.clip)) && !same(nodeI(legalClipNode - 1), rgb(P.clip)), 'legal-input LUT clips at the legal-coded clip level');

// 6. Export bundle and zip structure
const ex = F.exportAll(zr, { date: '2026-11-12' });
ok(ex.files.length === 2 * 2 + 2, 'file count');
const tf = JSON.parse(F.makeTfc4(m800)); ok(tf.ranges[0].pos === '0' && tf.ranges[tf.ranges.length - 1].pos === '100', 'tfc4 ends');
for (let i = 1; i < tf.ranges.length; i++) ok(parseFloat(tf.ranges[i].pos) > parseFloat(tf.ranges[i - 1].pos), 'tfc4 positions increase');
near(parseFloat(tf.ranges.find(r => r.rgba.r === '1' && r.rgba.g === '0' && r.rgba.b === '0').pos), 792 / 1023 * 100, 0.001, 'tfc4 clip position');
ok(ex.files.some(f => f.name.endsWith('Nikon_ZR_Log3G10_ISO1600_FalseColor_Legal_33.cube')), 'file naming');
ok(ex.zip[0] === 0x50 && ex.zip[1] === 0x4B, 'zip signature');
ok(F.crc32(new TextEncoder().encode('123456789')) === 0xCBF43926, 'crc32 check value');
ok(!/<script>/.test(F.makeReport(Object.assign({}, zr, { model: '<script>x</script>' }), [m800], {})), 'report escapes HTML');
ok(/Gunther Machu/.test(F.makeReport(Object.assign({}, zr, { credit: { org: 'CineD', tester: 'Gunther Machu', title: 'Nikon ZR Lab Test', url: 'https://www.cined.com/x' } }), [m800], {})), 'report credits the tester');
// no-floor mode (camera without Imatest data): no shadow colors, picture to the bottom
{ const nf = Object.assign({}, zr, { floorKnown: false, dr2: NaN, dr1: NaN, pictureStops: 1 });
  ok(F.validate(nf).length === 0, 'no-floor profile valid without DR figures');
  const m = F.buildModel(nf, 800);
  ok(m.nLo === 0 && isNaN(m.under2) && !m.zones.some(z => ['lo', 'caution', 'noise'].includes(z.kind)), 'no-floor: no shadow zones');
  const last = m.zones[m.zones.length - 1]; ok(last.kind === 'mid' && last.loCV === 0, 'picture runs to code value 0');
  for (let i = 1; i < m.zones.length; i++) near(m.zones[i].hiLin, m.zones[i - 1].loLin, 1e-12, 'no-floor zones contiguous');
  const T = F.clipThreshold(m, 1024, false), v = 120 / 1023, c = F.classify(m, v, v, v, T);
  ok(c.every(x => Math.abs(x - v) < 1e-9), 'deep shadow passes through as picture');
  ok(/Not measured/.test(F.makeReport(nf, [m], {})), 'report says floor not measured');
  const tf = JSON.parse(F.makeTfc4(m)); ok(tf.ranges[0].grayscale_up === 'false' && tf.ranges.some(r => r.grayscale_up === 'true'), 'tfc4 builds');
  F.makeCube(m, { size: 17, output: 'full', title: 't' }); }
// Sony Cine EI: signal stays at base, metered gray moves; chart says +6 over at base EI, +7 at one stop up
{ const v = { make: 'Sony', model: 'VENICE', curve: 'slog3', baseISO: 500, clipCV: F.CURVES.slog3.enc(0.18 * 64) * 1023, greyCV: 420, floorKnown: false, isoList: [250, 500, 1000], isoMode: 'gray', greyBand: 0.17, pictureStops: 1, lutSize: 33, conservativeClip: true };
  ok(F.validate(v).length === 0, 'Cine EI profile valid');
  const [a, b, c] = v.isoList.map(i => F.buildModel(v, i));
  near(b.over, 6, 1e-6, 'EI 500: +6 over'); near(c.over, 7, 1e-6, 'EI 1000: +7 over'); near(a.over, 5, 1e-6, 'EI 250: +5 over');
  near(c.clipCV, b.clipCV, 1e-6, 'Cine EI: clip code value fixed');
  ok(c.greyCV < b.greyCV - 50 && a.greyCV > b.greyCV + 50, `Cine EI: gray moves (${a.greyCV.toFixed(0)}/${b.greyCV.toFixed(0)}/${c.greyCV.toFixed(0)})`);
  near(F.CURVES.slog3.lin(c.greyCV / 1023), 0.09, 1e-9, 'EI 1000: gray lands at half the base exposure');
  ok(/Cine EI/.test(F.makeReport(v, [a, b, c], {})), 'report names the ISO behavior');
  ok(F.validate(Object.assign({}, v, { isoMode: 'bogus' })).length > 0, 'bad ISO mode rejected');
  ok(F.buildModel(Object.assign({}, zr, { isoShifts: false }), 1600).clipCV === F.buildModel(zr, 800).clipCV, 'legacy isoShifts:false = no shift'); }
// S-Log3 against Sony's published 90% value
near(F.CURVES.slog3.enc(0.9) * 1023, 598, 0.5, 'S-Log3 90% white');
// validation
ok(F.validate(Object.assign({}, zr, { greyCV: 800 })).length > 0, 'grey above clip rejected');
ok(F.validate(Object.assign({}, zr, { dr1: 9 })).length > 0, 'SNR1 < SNR2 rejected');

// camera database sanity
{ const DB = require('./cameras.js');
  for (const cam of DB) for (const k of cam.circuits) {
    const p = { make: cam.make, model: cam.model, curve: cam.curve, baseISO: k.baseISO, isoList: k.isos, isoMode: k.isoMode, clipCV: k.clipMax ? k.clipMax / k.clipOf * 1023 : k.clipCV, greyCV: k.grayCV, dr2: k.dr2, dr1: k.dr1, floorKnown: k.dr2 != null, greyBand: 0.17, pictureStops: 1, lutSize: 33, conservativeClip: true, signal: cam.signal };
    ok(F.validate(p).length === 0, `${cam.model} ${k.name} valid: ${F.validate(p)}`);
    const m = F.buildModel(p, k.baseISO); ok(m.over > 3 && m.over < 12, `${cam.model} ${k.name} stops over gray ${m.over.toFixed(2)}`);
    if (cam.signal) ok(/Measured on/.test(F.makeReport(p, [m], {})), 'report shows signal note');
  }
  const v = DB.find(c => c.model === 'VENICE'); const p = { curve: 'slog3' };
  near(Math.log2(F.CURVES.slog3.lin(887 / 1023) / F.CURVES.slog3.lin(426 / 1023)), 5.94, 0.02, 'Venice 2500: +5.9 over gray');
  for (const [i, d2, d1] of [[0, 13.0, 14.1], [1, 12.8, 13.9]]) { const k = v.circuits[i]; ok(k.dr2 === d2 && k.dr1 === d1, `Venice ${k.name}: own-test floor ${d2}/${d1}`); }
  // floor sits about 7.3 / 6.9 stops under the SDI gray (dr minus stops from gray to clip)
  near(13.0 - Math.log2(F.CURVES.slog3.lin(887 / 1023) / F.CURVES.slog3.lin(445 / 1023)), 7.32, 0.03, 'Venice 500: SNR 2 floor 7.3 under gray'); }
// OmniScope export across bases, one preset per distinct zone set
{ const DB = require('./cameras.js'), prof = (cam, k) => ({ make: cam.make, model: cam.model, curve: cam.curve, baseISO: k.baseISO, isoList: k.isos, isoMode: k.isoMode, clipCV: k.clipMax ? k.clipMax / k.clipOf * 1023 : k.clipCV, greyCV: k.grayCV, dr2: k.dr2, dr1: k.dr1, floorKnown: k.dr2 != null, greyBand: 0.17, pictureStops: 1, lutSize: 33, conservativeClip: true });
  const zrc = DB.find(c => c.model === 'ZR'), ven = DB.find(c => c.model === 'VENICE');
  const a = F.exportOmni(zrc.circuits.map(k => prof(zrc, k)));
  ok(a.presets === 4 && a.files.some(f => /ISO1600_OmniScope/.test(f.name)) && a.files.some(f => /report_Base6400\.html/.test(f.name)), 'ZR: 4 presets, report per base');
  const v = F.exportOmni(ven.circuits.map(k => Object.assign(prof(ven, k), { isoList: [k.baseISO, k.baseISO * 2] })));
  ok(v.presets === 2 && v.files.some(f => /Base2500_AllEI_OmniScope/.test(f.name)), 'Venice: one preset per base even with extra EIs listed');
  ok(!v.files.some(f => f.name.endsWith('.cube')), 'OmniScope zip has no LUTs');
  const l = F.exportLUTs(zrc.circuits.map(k => prof(zrc, k)));
  ok(l.files.filter(f => f.name.endsWith('.cube')).length === 8 && !l.files.some(f => f.name.endsWith('.tfc4')) && l.files.some(f => /profile_Base800\.json/.test(f.name)), 'LUT zip: 8 cubes, no presets'); }
console.log(`${n} checks passed`);
// ALEXA 35: ProRes sheet is the same clip read legal; EI 3200 lands above 1023
{ const DB = require('./cameras.js'), a = DB.find(c => c.model === 'ALEXA 35'), k = a.circuits[0];
  near(F.legalToFullCV(54144 / 65535 * 1023), 58432 / 65535 * 1023, 0.5, 'A35 ProRes clip = ARRIRAW clip after legal expansion');
  const p = { curve: 'logc4', baseISO: 800, isoMode: 'clip', clipCV: k.clipCV, greyCV: 285, dr2: k.dr2, dr1: k.dr1, floorKnown: true, greyBand: 0.17, pictureStops: 1, lutSize: 33 };
  { const m = F.buildModel(p, 3200); ok(m.clipOutOfRange || m.clipCV > 1010, 'A35 EI 3200 luma clip at the LogC4 top, as the 1022 sheet shows'); } console.log('A35 checks ok'); }
// RED bodies added from Imatest sheets, 2026-12-16: numbers as printed, and red must be reachable in every exported preset
{ const DB = require('./cameras.js'), want = { 'V-RAPTOR 8K S35': [909, 13.4, 14.8, 4], 'KOMODO-X': [862.2, 12.9, 14.5, 5], 'KOMODO 6K': [837.2, 12.5, 13.6, 5] };
  for (const [model, [clip, d2, d1, presets]] of Object.entries(want)) {
    const c = DB.find(x => x.make === 'RED' && x.model === model), k = c.circuits[0], cv = k.clipMax ? k.clipMax / k.clipOf * 1023 : k.clipCV;
    near(cv, clip, 0.1, model + ' clip'); ok(k.dr2 === d2 && k.dr1 === d1, model + ' DR as printed');
    const e = F.exportOmni([{ make: c.make, model, curve: c.curve, baseISO: 800, isoList: k.isos, isoMode: k.isoMode, clipCV: cv, greyCV: k.grayCV, dr2: d2, dr1: d1, floorKnown: true, greyBand: 0.17, pictureStops: 1, lutSize: 33 }]);
    ok(e.presets === presets, model + ' preset count');
    for (const f of e.files.filter(f => f.name.endsWith('.tfc4'))) ok(JSON.parse(f.text).ranges.some(r => r.rgba.r === '1' && r.rgba.g === '0' && r.rgba.b === '0'), f.name + ' has red');
  } console.log(`${n} checks passed in total`); }
// Nikon ZR: the author's clipped R3D frames must land in red in the exported OmniScope presets
{ const c = require('./cameras.js').find(x => x.model === 'ZR'), seen = { 800: 792, 1600: 861.9, 3200: 722.9, 6400: 792 };
  for (const k of c.circuits) for (const iso of k.isos) {
    const m = F.buildModel({ make: c.make, model: c.model, curve: c.curve, baseISO: k.baseISO, isoMode: k.isoMode, clipCV: k.clipCV, greyCV: k.grayCV, dr2: k.dr2, dr1: k.dr1, greyBand: 0.17 }, iso);
    const red = Math.min(...JSON.parse(F.makeTfc4(m)).ranges.filter(r => r.rgba.r === '1' && r.rgba.g === '0' && r.rgba.b === '0').map(r => +r.pos)) * 10.23;
    ok(red < seen[iso] - 1 && red > seen[iso] - 4, `ZR ISO ${iso}: red from ${red.toFixed(1)}, frame clip ${seen[iso]}`); console.log(`ZR ISO ${iso}: red from ${red.toFixed(1)}, frames clip at ${seen[iso]}`);
  } console.log(`${n} checks passed in total`); }
