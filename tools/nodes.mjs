import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder': MeshoptDecoder});
for (const f of process.argv.slice(2)) {
  const doc = await io.read(f); const root = doc.getRoot();
  const sc = root.listScenes()[0];
  const out = [];
  const walk = (n, d) => { const m = n.getMesh(); out.push('  '.repeat(d) + n.getName() + (m ? ` [mesh ${m.getName()}]` : '') + ' t=' + n.getTranslation().map(v=>v.toFixed(1)) + ' s=' + n.getScale().map(v=>v.toFixed(2))); n.listChildren().forEach(c => walk(c, d + 1)); };
  sc.listChildren().forEach(n => walk(n, 0));
  console.log('==', f, out.length); console.log(out.slice(0, 80).join('\n'));
}
