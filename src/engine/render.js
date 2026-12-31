import * as THREE from 'three/webgpu';
import { pass, mrt, output, normalView, velocity, vec2, vec3, vec4, float, uniform, mix, smoothstep, saturate, screenUV, renderOutput, dot, pow, max, Fn, packNormalToRGB, unpackRGBToNormal, sample, interleavedGradientNoise, screenCoordinate, time, luminance, depthPass } from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { motionBlur } from 'three/addons/tsl/display/MotionBlur.js';
import { strahlen, kontakt, belichtung } from './volum.js';
import { aus } from './aus.js';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';

export const QUALITY = {
  niedrig: { scale: .7, tex: 512, aniso: 2, shadow: 1024, shadowR: 55, soft: 1.5, terrain: 0, lod: 90, reflect: 0, ao: 0, taa: false, bloom: true, rays: 0, mblur: 0, veg: .35, props: 140, parts: 500, clip: 5, clipN: 65, clutter: 0, detail: 0, casc: 1, clouds: 0, volum: 0, contact: false, debris: 40, voxel: 1, vapor: 24 },
  mittel: { scale: .85, tex: 1024, aniso: 4, shadow: 2048, shadowR: 70, soft: 2, terrain: 1, lod: 130, reflect: .35, ao: .5, taa: true, bloom: true, rays: 0, mblur: 5, veg: .65, props: 210, parts: 900, clip: 6, clipN: 97, clutter: .5, detail: 1, casc: 2, clouds: 0, volum: 10, contact: false, debris: 120, voxel: 1, vapor: 48 },
  hoch: { scale: 1, tex: 1024, aniso: 8, shadow: 4096, shadowR: 90, soft: 2.5, terrain: 1, lod: 180, reflect: .5, ao: .5, taa: true, bloom: true, rays: 28, mblur: 8, veg: 1, props: 300, parts: 1400, clip: 7, clipN: 129, clutter: 1, detail: 1, casc: 3, clouds: 0, volum: 24, contact: true, debris: 240, voxel: 1, vapor: 80 },
  ultra: { scale: 1, tex: 1024, aniso: 16, shadow: 4096, shadowR: 110, soft: 3, terrain: 1, lod: 260, reflect: .75, ao: 1, taa: true, bloom: true, rays: 48, mblur: 12, veg: 1.4, props: 420, parts: 2000, clip: 7, clipN: 193, clutter: 1.6, detail: 2, casc: 3, clouds: 1, volum: 40, contact: true, debris: 400, voxel: 1, vapor: 128 },
};
export async function createRenderer(canvas, { forceWebGL = false } = {}) {
  const r = new THREE.WebGPURenderer({ canvas, antialias: false, forceWebGL, powerPreference: 'high-performance' }); await r.init();
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.AgXToneMapping; return r;
}
export function createPipeline(renderer, scene, camera, sky, q, opt = {}) {
  const pipe = new THREE.RenderPipeline(renderer), K = sky.look, u = { expo: uniform(K.expo), hurt: uniform(0), blur: uniform(opt.motionBlur === false ? 0 : .55), flash: uniform(0), scope: uniform(0), supp: uniform(0) };
  const sp = pass(scene, camera), needN = q.ao > 0, needV = q.taa || q.mblur > 0; const m = { output }; if (needN) m.normal = packNormalToRGB(normalView); if (needV) m.velocity = velocity; if (needN || needV) { const M = mrt(m); if (needN) M.setBlendMode('normal', new THREE.BlendMode(THREE.NormalBlending)); if (needV) M.setBlendMode('velocity', new THREE.BlendMode(THREE.NormalBlending)); sp.setMRT(M); }
  if (needN) sp.getTexture('normal').type = THREE.UnsignedByteType;
  const color = sp.getTextureNode('output'), depth = sp.getTextureNode('depth'); let c = color;
  const schritte = [], S = x => { schritte.push(x); return x; }, norm = needN && (uv => unpackRGBToNormal(sp.getTextureNode('normal').sample(uv)));
  // Verdeckung dunkelt vor allem das Umgebungslicht ab und färbt sich warm (Licht prallt mehrfach zwischen Sandflächen)
  if (q.ao) { const a = ao(depth, sample(norm), camera); a.resolutionScale = q.ao; a.radius.value = .9; a.thickness.value = 1.2; a.scale.value = 1.15; a.samples.value = q.ao < 1 ? 8 : 16; a.useTemporalFiltering = q.taa; const k = a.getTextureNode().r, lum = saturate(luminance(color.rgb).mul(.35)), warm = pow(vec3(k), vec3(.78, .92, 1.08)); c = vec4(color.rgb.mul(mix(warm, vec3(1), lum.mul(.6))), color.a); }
  if (q.contact && needN && !aus('kontakt')) { const k = S(kontakt(depth, norm, camera, sky)); c = vec4(c.rgb.mul(k.getTextureNode().r), c.a); }
  if ((q.volum ?? 0) > 0 && K.volum && !aus('strahlen')) c = S(strahlen(depth, camera, sky, q.volum)).auf(c);
  if (q.taa) c = traa(c, depth, sp.getTextureNode('velocity'), camera);
  if (q.mblur) { const v = sp.getTextureNode('velocity').xy.mul(u.blur), l = v.length().max(1e-6); c = motionBlur(c.getTextureNode ? c.getTextureNode() : c, v.mul(l.min(.045).div(l)).mul(vec2(.5, -.5)), q.mblur); }
  if (q.bloom) c = c.add(bloom(c, .22, .6, 1.15));
  // Belichtung passt sich an (innen/aussen), danach Farbkorrektur: AgX, kühle Schatten und warme Lichter, Sättigung, Kontrast, Vignette, Korn
  const auto = aus('belichtung') ? float(.44) : S(belichtung(color, camera, { ziel: .22, kraft: .7, min: .2, max: 2.4 })).getTextureNode().r, expo = u.expo.mul(auto);
  const grade = Fn(() => {
    const g = K.grade, d = screenUV.sub(.5), vig = smoothstep(.95, .25, d.mul(vec2(1.05, 1)).length()); let x = c.rgb.mul(expo).add(vec3(1, .95, .85).mul(u.flash));
    x = renderOutput(vec4(x, 1), THREE.AgXToneMapping, THREE.SRGBColorSpace).rgb; x = x.mul(vec3(...g.gain)).add(vec3(...g.lift)); const l = luminance(x); x = mix(vec3(l), x, u.hurt.mul(-.6).add(g.sat)); x = saturate(x.mul(mix(vec3(...g.kalt), vec3(...g.warm), smoothstep(.16, .7, l)))); const s = x.mul(x).mul(x.mul(-2).add(3)); x = mix(x, s, (g.con - 1) * 3.2 + .12);
    x = x.mul(vig.mul(.26).add(.74)); x = mix(x, x.mul(vec3(1, .35, .28)), u.hurt.mul(smoothstep(.2, .75, d.length()))); x = x.mul(smoothstep(.15, .7, d.length()).mul(u.supp).mul(-.55).add(1)); return vec4(x.add(interleavedGradientNoise(screenCoordinate.xy.add(time.mul(60).fract().mul(97))).sub(.5).mul(.018)), 1);
  })(), out = aus('farbe') ? renderOutput(vec4(c.rgb.mul(expo), 1), THREE.AgXToneMapping, THREE.SRGBColorSpace) : grade; pipe.outputColorTransform = false; pipe.outputNode = q.taa ? out : fxaa(out); pipe.uniforms = u; pipe.scenePass = sp; pipe.schritte = schritte; return pipe;
}
