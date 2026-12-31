// Jolt Physics (WASM, ein Faden): starre Körper für Trümmer, Requisiten, Fahrzeugteile und Gefallene. Boden als Höhenfeld-Kacheln, Bauten als Quader, Voxelkörper blockweise als Netz.
// Spielfiguren und Fahrzeuge bleiben in der eigenen Physik und stossen hier als geführte Körper mit.
import { HALF, N } from '../world/layout.js';
let modul = null;
export async function ladeJolt(puffer) { // puffer: () => ArrayBuffer der .wasm-Datei
  if (modul) return modul; const [{ default: fabrik }, m] = await Promise.all([import('jolt-physics/wasm'), puffer().then(b => WebAssembly.compile(b))]);
  return modul = await new Promise((ok, err) => { fabrik({ instantiateWasm: (imp, fertig) => { WebAssembly.instantiate(m, imp).then(fertig, err); return {}; } }).then(ok, err); });
}
export const FEST = 0, KLEIN = 1, DING = 2, GEFUEHRT = 3, PUPPE = 4, HUELSE = 5, K = 128;
export class JoltWelt {
  constructor(J, ph) {
    this.J = J; this.ph = ph; const F = new J.ObjectLayerPairFilterTable(6); for (const [a, b] of [[0, 1], [0, 2], [0, 4], [0, 5], [1, 1], [1, 2], [1, 3], [1, 4], [2, 2], [2, 3], [2, 4], [3, 4]]) F.EnableCollision(a, b); const B = new J.BroadPhaseLayerInterfaceTable(6, 2), b0 = new J.BroadPhaseLayer(0), b1 = new J.BroadPhaseLayer(1); for (let i = 0; i < 6; i++) B.MapObjectToBroadPhaseLayer(i, i ? b1 : b0);
    const S = new J.JoltSettings(); S.mMaxBodies = 20000; S.mMaxBodyPairs = 16384; S.mMaxContactConstraints = 6144; S.mObjectLayerPairFilter = F; S.mBroadPhaseLayerInterface = B; S.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(B, 2, F, 6); this.welt = new J.JoltInterface(S); J.destroy(S); this.sys = this.welt.GetPhysicsSystem(); this.bi = this.sys.GetBodyInterface(); this.sys.SetGravity(new J.Vec3(0, -9.81, 0));
    this.v = new J.Vec3(0, 0, 0); this.v2 = new J.Vec3(0, 0, 0); this.r = new J.RVec3(0, 0, 0); this.q = new J.Quat(0, 0, 0, 1); this.formen = new Map(); this.kacheln = new Map(); this.beulen = new Set(); this.rest = 0; this.ms = 0; this.aktiv = 0; this.box = new Map(); this.vox = new Map(); this.schritte = 0;
  }
  // --- feste Welt ---
  bau() { const n = Math.ceil((N - 1) / (K - 1)); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) this.kachel(i, j); for (const b of this.ph.boxes) if (!b.dyn) this.quader(b); for (const k of this.ph.zer?.koerper || []) this.voxNeu(k, k.bloecke); this.sys.OptimizeBroadPhase(); }
  kachel(i, j) { const J = this.J, H = this.ph.H, s = new J.HeightFieldShapeSettings(), n = K, a = i * (n - 1), b = j * (n - 1); s.mOffset.Set(0, 0, 0); s.mScale.Set(1, 1, 1); s.mSampleCount = n; s.mBlockSize = 4; s.mHeightSamples.resize(n * n); const p = J.getPointer(s.mHeightSamples.data()) >> 2; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) J.HEAPF32[p + y * n + x] = H[Math.min(N - 1, b + y) * N + Math.min(N - 1, a + x)]; const f = s.Create().Get(); this.weg(this.kacheln.get(j * 64 + i)); this.kacheln.set(j * 64 + i, this.fest(f, a - HALF, 0, b - HALF, 0, .85)); J.destroy(s); }
  // Boden hat sich geändert (Krater)
  boden(x, z, r) { const f = v => Math.floor((v + HALF) / (K - 1)); for (let j = Math.max(0, f(z - r)); j <= f(z + r); j++) for (let i = Math.max(0, f(x - r)); i <= f(x + r); i++) if (this.kacheln.has(j * 64 + i)) { this.beulen.add(j * 64 + i); this.kachel(i, j); } }
  fest(form, x, y, z, yaw, reib = .8) { const J = this.J; this.r.Set(x, y, z); this.q.Set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)); const c = new J.BodyCreationSettings(form, this.r, this.q, J.EMotionType_Static, FEST); c.mFriction = reib; const b = this.bi.CreateBody(c); J.destroy(c); this.bi.AddBody(b.GetID(), J.EActivation_DontActivate); return b; }
  weg(b) { if (!b) return; this.bi.RemoveBody(b.GetID()); this.bi.DestroyBody(b.GetID()); }
  quader(b) { this.box.set(b, this.fest(this.formBox(b.hx, b.hy, b.hz), b.x, b.y, b.z, b.yaw)); }
  quaderWeg(b) { this.weg(this.box.get(b)); this.box.delete(b); }
  voxNeu(k, neu) { let L = this.vox.get(k); if (!L) { this.vox.set(k, L = []); neu = k.bloecke; } for (const b of neu) { this.weg(L[b.i]); L[b.i] = b.m?.idx.length ? this.fest(this.formNetz(b.m), k.x, k.y, k.z, 0) : null; } }
  wecke(x, y, z, r) { const J = this.J; this.v.Set(x - r, y - r, z - r); this.v2.Set(x + r, y + r, z + r); const B = new J.AABox(this.v, this.v2); this.bpf ||= new J.BroadPhaseLayerFilter(); this.olf ||= new J.ObjectLayerFilter(); this.bi.ActivateBodiesInAABox(B, this.bpf, this.olf); J.destroy(B); }
  voxWeg(k) { for (const b of this.vox.get(k) || []) this.weg(b); this.vox.delete(k); }
  // Speicher zurückgeben, bevor eine neue Welt entsteht: der wasm-Speicher ist fest
  ende() { for (const f of this.formen.values()) f.Release(); this.formen.clear(); this.J.destroy(this.welt); this.welt = null; }
  // --- Formen (gemerkt nach Mass) ---
  form(key, mk) { let f = this.formen.get(key); if (!f) { f = mk(); f.AddRef(); this.formen.set(key, f); } return f; }
  formBox(a, b, c) { const J = this.J; [a, b, c] = [a, b, c].map(v => Math.max(.01, Math.round(v * 200) / 200)); return this.form(`b${a},${b},${c}`, () => { const v = new J.Vec3(a, b, c), f = new J.BoxShape(v, Math.min(.03, Math.min(a, b, c) * .3)); J.destroy(v); return f; }); }
  formZyl(h, r) { const J = this.J; return this.form(`z${h},${r}`, () => new J.CylinderShape(h, r, Math.min(.03, r * .3, h * .3))); }
  formKapsel(h, r) { const J = this.J; return this.form(`k${h},${r}`, () => new J.CapsuleShape(h, r)); }
  formHuelle(p) { const J = this.J, s = new J.ConvexHullShapeSettings(), v = this.v; for (let i = 0; i < p.length; i += 3) { v.Set(p[i], p[i + 1], p[i + 2]); s.mPoints.push_back(v); } const r = s.Create(), f = r.HasError() ? null : r.Get(); J.destroy(s); return f; }
  formNetz(m) { const J = this.J, V = new J.VertexList(), T = new J.IndexedTriangleList(), n = m.pos.length / 3, t = m.idx.length / 3; V.resize(n); T.resize(t); J.HEAPF32.set(m.pos, J.getPointer(V.at(0)) >> 2); const p = J.getPointer(T.at(0)) >> 2, w = t > 1 ? (J.getPointer(T.at(1)) >> 2) - p : 5; for (let i = 0; i < t; i++) { for (let c = 0; c < 3; c++) J.HEAPU32[p + i * w + c] = m.idx[i * 3 + c]; for (let c = 3; c < w; c++) J.HEAPU32[p + i * w + c] = 0; } this.pm ||= new J.PhysicsMaterialList(); const s = new J.MeshShapeSettings(V, T, this.pm), f = s.Create().Get(); J.destroy(s); J.destroy(V); J.destroy(T); return f; }
  // --- bewegliche Körper --- o: {form, p, q:[x,y,z,w], v, w, masse, reib, feder, schicht, daempf, ccd}
  dazu(o) {
    const J = this.J; this.r.Set(o.p.x, o.p.y, o.p.z); this.q.Set(...(o.q || [0, 0, 0, 1])); const c = new J.BodyCreationSettings(o.form, this.r, this.q, o.gefuehrt ? J.EMotionType_Kinematic : J.EMotionType_Dynamic, o.schicht ?? KLEIN); c.mFriction = o.reib ?? .7; c.mRestitution = o.feder ?? .12; c.mLinearDamping = .05; c.mAngularDamping = o.daempf ?? .25; c.mMaxAngularVelocity = 30; if (o.masse) { c.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia; c.mMassPropertiesOverride.mMass = o.masse; } if (o.ccd) c.mMotionQuality = J.EMotionQuality_LinearCast; if (o.gruppe) { c.mCollisionGroup.SetGroupFilter(o.gruppe[0]); c.mCollisionGroup.SetGroupID(o.gruppe[1]); c.mCollisionGroup.SetSubGroupID(o.gruppe[2]); }
    if (o.v) c.mLinearVelocity.Set(o.v.x, o.v.y, o.v.z); if (o.w) c.mAngularVelocity.Set(o.w.x, o.w.y, o.w.z); const b = this.bi.CreateBody(c); J.destroy(c); if (!b || J.getPointer(b) === 0) return null; this.bi.AddBody(b.GetID(), o.ruht ? J.EActivation_DontActivate : J.EActivation_Activate); return b;
  }
  fuehre(b, p, q, dt) { this.r.Set(p.x, p.y, p.z); this.q.Set(q[0], q[1], q[2], q[3]); this.bi.MoveKinematic(b.GetID(), this.r, this.q, dt); }
  setze(b, p, q, wach) { this.r.Set(p.x, p.y, p.z); this.q.Set(q[0], q[1], q[2], q[3]); this.bi.SetPositionAndRotation(b.GetID(), this.r, this.q, wach ? this.J.EActivation_Activate : this.J.EActivation_DontActivate); }
  tempo(b, v, w) { this.v.Set(v.x, v.y, v.z); this.v2.Set(w?.x || 0, w?.y || 0, w?.z || 0); this.bi.SetLinearAndAngularVelocity(b.GetID(), this.v, this.v2); }
  stoss(b, x, y, z, px, py, pz) { this.v.Set(x, y, z); if (px === undefined) this.bi.AddImpulse(b.GetID(), this.v); else { this.r.Set(px, py, pz); this.bi.AddImpulse(b.GetID(), this.v, this.r); } }
  lese(b, o) { const p = b.GetPosition(); o.x = p.GetX(); o.y = p.GetY(); o.z = p.GetZ(); const q = b.GetRotation(); o.q[0] = q.GetX(); o.q[1] = q.GetY(); o.q[2] = q.GetZ(); o.q[3] = q.GetW(); return o; }
  // Fester Takt 60/s, höchstens drei Teilschritte je Bild
  schritt(dt) { const h = 1 / 60; this.rest = Math.min(this.rest + dt, h * 3.5); const t0 = performance.now(); let n = 0; while (this.rest >= h) { this.rest -= h; this.welt.Step(h, 1); n++; } this.schritte = n; if (n) { const m = (performance.now() - t0) / n; this.ms += (m - this.ms) * .05; this.spitze = Math.max(this.spitze || 0, m); } return n; }
}
