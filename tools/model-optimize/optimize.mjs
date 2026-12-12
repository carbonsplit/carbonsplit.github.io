// Rebuilds public/models/mustang-web-v3.glb from the original export.
//
// Setup (once, outside the site's own dependencies):
//   cd tools/model-optimize && npm i --no-save @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 draco3dgltf meshoptimizer sharp
// Command that produced mustang-web-v3.glb:
//   QP=12 QN=8 QT=10 node optimize.mjs <source.glb> ../../public/models/mustang-web-v3.glb draco 0.3 0.01 256
//
// Steps: drop meshes the site always hides, keep only POSITION/NORMAL/TEXCOORD_0
// (the export carried up to 10 UV sets per mesh), weld + simplify with locked
// borders, resize textures to 256px WebP, then Draco-compress with reduced
// quantisation. Node names the code looks up (Object_76, Object_62, ...) survive.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRDracoMeshCompression } from '@gltf-transform/extensions';
import { dedup, prune, weld, simplify, meshopt, draco, textureCompress, resample, quantize, reorder } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import draco3d from 'draco3dgltf';
import sharp from 'sharp';
import { gzipSync } from 'zlib';

const [,, input, output, mode = 'meshopt', ratio = '0.5', error = '0.001', texSize = '256'] = process.argv;
await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'draco3d.decoder': await draco3d.createDecoderModule(),
  'draco3d.encoder': await draco3d.createEncoderModule(),
  'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder,
});
const doc = await io.read(input);
const root = doc.getRoot();

// 1. Drop geometry the site always hides (see pitScene.js / carFinish.js).
const HIDDEN_NODES = new Set(['Object_46', 'Object_154', 'Object_148']);
for (const node of root.listNodes()) {
  const mesh = node.getMesh(); if (!mesh) continue;
  if (HIDDEN_NODES.has(node.getName())) { node.setMesh(null); continue; }
  for (const prim of mesh.listPrimitives()) {
    const mat = prim.getMaterial()?.getName();
    if (mat === 'mat_804' || (mat === 'mat_330' && prim.getAttribute('POSITION').getCount() === 4)) prim.dispose();
  }
}

// 2. Keep only the vertex data the renderer reads: POSITION, NORMAL, TEXCOORD_0
//    (code clones it as sourceHorseUV), extra UV sets only if a texture uses them,
//    TANGENT only with a normal map.
for (const mesh of root.listMeshes()) for (const prim of mesh.listPrimitives()) {
  const m = prim.getMaterial();
  const used = new Set([0]);
  if (m) for (const info of [m.getBaseColorTextureInfo(), m.getEmissiveTextureInfo(), m.getMetallicRoughnessTextureInfo(), m.getNormalTextureInfo(), m.getOcclusionTextureInfo()]) if (info) used.add(info.getTexCoord());
  for (const sem of prim.listSemantics()) {
    const uv = /^TEXCOORD_(\d+)$/.exec(sem);
    if (uv && !used.has(+uv[1])) prim.setAttribute(sem, null);
    if (sem === 'TANGENT' && !m?.getNormalTexture()) prim.setAttribute(sem, null);
    if (/^COLOR_/.test(sem)) prim.setAttribute(sem, null);
  }
}

await doc.transform(
  dedup(),
  prune({ keepAttributes: true, keepLeaves: false }),
  weld(),
  ...(+ratio < 1 ? [simplify({ simplifier: MeshoptSimplifier, ratio: +ratio, error: +error, lockBorder: true })] : []),
  prune({ keepAttributes: true, keepLeaves: false }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [+texSize, +texSize], quality: 80 }),
);

if (mode === 'meshopt') {
  root.listExtensionsUsed().filter(e => e.extensionName === 'KHR_draco_mesh_compression').forEach(e => e.dispose());
  await doc.transform(reorder({ encoder: MeshoptEncoder }), quantize(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
} else {
  // Draco is a document extension; strip any meshopt use first.
  root.listExtensionsUsed().filter(e => e.extensionName === 'EXT_meshopt_compression').forEach(e => e.dispose());
  await doc.transform(draco({ method: 'edgebreaker', quantizePosition: +(process.env.QP||14), quantizeNormal: +(process.env.QN||10), quantizeTexcoord: +(process.env.QT||12), encodeSpeed: 0, decodeSpeed: 5 }));
}

const buf = await io.writeBinary(doc);
(await import('fs')).writeFileSync(output, buf);
let v = 0, t = 0;
for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) { v += p.getAttribute('POSITION').getCount(); t += (p.getIndices()?.getCount() ?? 0) / 3; }
console.log(`${mode} ratio=${ratio} err=${error} tex=${texSize}: ${(buf.byteLength/1024).toFixed(0)} KB raw, ${(gzipSync(buf,{level:9}).byteLength/1024).toFixed(0)} KB gzip | verts ${v} tris ${Math.round(t)}`);
