// Floors for the waiting room and the services. textures.js lays them out in world space. `wet` is shader code that makes parts of a floor shine.
const { random } = Math, r = (a, b) => a + random() * (b - a);
const grain = (x, s, n, k) => { for (let i = 0; i < n; i++) { const v = r(-1, 1); x.fillStyle = v > 0 ? `rgba(255,255,255,${k * v})` : `rgba(0,0,0,${-k * v})`; x.fillRect(r(0, s), r(0, s), r(1, 2.4), r(1, 2.4)); } };
const flecks = (x, s, n, cs) => { for (let i = 0; i < n; i++) { x.save(); x.translate(r(8, s - 8), r(8, s - 8)); x.rotate(r(0, 6)); x.fillStyle = cs[i % cs.length]; x.fillRect(-r(1, 4), -r(1, 2.5), r(3, 8), r(2, 4)); x.restore(); } };
const wheelmarks = (x, s, n) => { for (let i = 0; i < n; i++) { x.strokeStyle = `rgba(40,58,56,${r(0.05, 0.14)})`; x.lineWidth = r(1.5, 3); const y = r(0, s), a = r(0, s); x.beginPath(); x.moveTo(a, y); x.lineTo(a + r(60, 230), y + r(-6, 6)); x.stroke(); } };
export const NIGHT_FLOORS = {
  wardlino: (x, s) => { x.fillStyle = '#c4d6c1'; x.fillRect(0, 0, s, s); x.fillStyle = '#b7ccb8'; for (let a = 0; a < 2; a++) x.fillRect(a * s / 2, a * s / 2, s / 2, s / 2); flecks(x, s, 420, ['#a3bfae', '#dfe9d8', '#c9c99f', '#93b0a4']); grain(x, s, 9000, 0.05); x.strokeStyle = 'rgba(70,100,88,0.3)'; x.lineWidth = 2; for (const p of [1, s / 2]) { x.beginPath(); x.moveTo(p, 0); x.lineTo(p, s); x.moveTo(0, p); x.lineTo(s, p); x.stroke(); } },
  wardlane: (x, s) => { x.fillStyle = '#cddbce'; x.fillRect(0, 0, s, s); flecks(x, s, 360, ['#b4c6b8', '#e6eee2', '#a3b6aa']); grain(x, s, 9000, 0.06); wheelmarks(x, s, 26); },
  wardwet: (x, s) => { x.fillStyle = '#8fbcc2'; x.fillRect(0, 0, s, s); for (let i = 0; i < 40; i++) { x.strokeStyle = `rgba(255,255,255,${r(0.05, 0.16)})`; x.lineWidth = r(8, 24); const a = r(0, s), y = r(0, s); x.beginPath(); x.arc(a, y, r(50, 130), r(0, 3), r(3, 6)); x.stroke(); } grain(x, s, 6000, 0.04); },
  wettarmac: (x, s) => { x.fillStyle = '#4b4f58'; x.fillRect(0, 0, s, s); grain(x, s, 22000, 0.2); for (let i = 0; i < 5; i++) { x.strokeStyle = 'rgba(12,14,18,0.5)'; x.lineWidth = r(1.5, 3); let a = r(0, s), b = r(0, s); x.beginPath(); x.moveTo(a, b); for (let k = 0; k < 5; k++) { a += r(-40, 40); b += r(-40, 40); x.lineTo(a, b); } x.stroke(); } },
};
export const NIGHT_TILES = {
  wardlino: { tile: 4, vary: 0.04, rough: 0.6 }, wardlane: { tile: 5, vary: 0.05, rough: 0.7 },
  wardwet: { tile: 6, vary: 0.05, wet: 'float wa = gn(vWp * vec2(0.8, 1.6) + uTime * 0.12); roughnessFactor = 0.12 + 0.3 * smoothstep(0.35, 0.7, wa); totalEmissiveRadiance += vec3(0.5, 0.62, 0.62) * smoothstep(0.66, 0.72, wa) * 0.3;' },
  // rain has collected in the dips
  wettarmac: { tile: 6, vary: 0.3, wet: 'float pd = smoothstep(0.5, 0.68, 0.65 * gn(vWp * vec2(0.24, 0.34) + 3.) + 0.35 * gn(vWp * vec2(0.8, 1.1))); roughnessFactor = mix(0.62, 0.27, pd); diffuseColor.rgb *= mix(1., 0.34, pd); totalEmissiveRadiance += vec3(0.012, 0.018, 0.03) * pd;' },
};
