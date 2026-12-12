import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The pit is ~1,500 small static meshes. Drawing each one is a separate GPU
// call, which is what actually limits weak machines. This folds every static
// mesh that shares a look into a single mesh, so the whole lane costs roughly
// one draw call per distinct material.

const custom = m => Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile');
const uuid = t => t?.uuid ?? '';
const rgb = c => c ? `${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)}` : '';

function lookKey(m) {
  if (custom(m)) return m.uuid; // shader-patched materials stay individual
  return [
    m.type, rgb(m.color), rgb(m.emissive), m.emissiveIntensity, m.roughness, m.metalness,
    uuid(m.map), uuid(m.emissiveMap), m.transparent, m.opacity, m.side, m.depthWrite,
    m.blending, m.alphaTest, m.toneMapped, m.fog, m.polygonOffset, m.polygonOffsetFactor,
  ].join('|');
}

export function batchStatic(T, root, { skip = [], geometries = [] } = {}) {
  root.updateMatrixWorld(true);
  const skipped = new Set(skip);
  const groups = new Map();
  let before = 0;

  const visit = object => {
    if (skipped.has(object)) return;
    if (object.isMesh && !object.isInstancedMesh && !object.isSkinnedMesh && object.visible && !Array.isArray(object.material) && !object.userData.dynamic) {
      before += 1;
      const key = `${lookKey(object.material)}#${object.castShadow}${object.receiveShadow}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(object);
    }
    for (const child of object.children) visit(child);
  };
  visit(root);

  let after = before;
  for (const meshes of groups.values()) {
    if (meshes.length < 2) continue;
    // Only attributes every member has can be merged; keep the common set.
    const names = Object.keys(meshes[0].geometry.attributes).filter(n => meshes.every(o => o.geometry.attributes[n]));
    if (!names.includes('position')) continue;
    const indexed = meshes.every(o => o.geometry.index);
    const parts = meshes.map(o => {
      let g = o.geometry.clone();
      for (const n of Object.keys(g.attributes)) if (!names.includes(n)) g.deleteAttribute(n);
      g.morphAttributes = {};
      g.clearGroups();
      if (!indexed && g.index) g = g.toNonIndexed();
      g.applyMatrix4(o.matrixWorld);
      return g;
    });
    const merged = mergeGeometries(parts, false);
    parts.forEach(g => g.dispose());
    if (!merged) continue;
    const first = meshes[0];
    const batch = new T.Mesh(merged, first.material);
    batch.name = `batch:${first.material.name || first.material.type}:${meshes.length}`;
    batch.castShadow = first.castShadow;
    batch.receiveShadow = first.receiveShadow;
    batch.renderOrder = first.renderOrder;
    batch.matrixAutoUpdate = false;
    root.add(batch);
    geometries.push(merged);
    for (const o of meshes) o.removeFromParent();
    after -= meshes.length - 1;
  }
  return { before, after };
}
