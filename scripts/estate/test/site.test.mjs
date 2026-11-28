// SITE's tree grouping: a species whose shared mesh the exporter wrote as
// several identical copies (Bonsai-Estate v1.3's Yellow flame) packs as one;
// copies that differ are still refused (lib/site.mjs meshContent).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Document } from '@gltf-transform/core';
import { meshContent } from '../lib/site.mjs';

const tree = (doc, crown = 1) => {
  const mesh = doc.createMesh('Yellow_flame');
  for (const [name, y] of [['Bark', 0], ['Foliage', crown]]) {
    const position = doc.createAccessor().setType('VEC3').setArray(new Float32Array([0, y, 0, 1, y, 0, 0, y + 1, 0]));
    const indices = doc.createAccessor().setType('SCALAR').setArray(new Uint16Array([0, 1, 2]));
    mesh.addPrimitive(doc.createPrimitive().setAttribute('POSITION', position).setIndices(indices).setMaterial(doc.createMaterial(name)));
  }
  return mesh;
};

describe('SITE tree meshes (meshContent)', () => {
  it('two copies of one mesh have the same content', () => {
    const doc = new Document();
    const a = tree(doc); const b = tree(doc);
    assert.notEqual(a, b);
    assert.equal(meshContent(a), meshContent(b));
  });

  it('a moved vertex or another material is another mesh', () => {
    const doc = new Document();
    assert.notEqual(meshContent(tree(doc)), meshContent(tree(doc, 2)));
    const c = tree(doc);
    c.listPrimitives()[1].setMaterial(doc.createMaterial('Bark'));
    assert.notEqual(meshContent(tree(doc)), meshContent(c));
  });
});
