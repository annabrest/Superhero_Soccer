// Compresses a GLB: WebP textures + smaller geometry.  node tools/pack.mjs in.glb out.glb [quality]
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { dedup, prune, resample, textureCompress, quantize } from '@gltf-transform/functions'; import sharp from 'sharp';
const [, , a, b, q = 86] = process.argv; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const d = await io.read(a); await d.transform(resample(), dedup(), prune({ keepLeaves: true }), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: +q }), quantize()); await io.write(b, d);
