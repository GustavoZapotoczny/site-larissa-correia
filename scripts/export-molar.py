"""Blender stage of model-molar.py. Recalculate normals, reduce faces and export glTF."""
from pathlib import Path
import sys

import bmesh
import bpy
import numpy as np

source, output, *options = sys.argv[sys.argv.index('--') + 1:]
triangle_budget = int(options[0]) if options else 11800
refined = 'v81' in options
bpy.ops.wm.read_factory_settings(use_empty=True)
data = np.load(source)
vertices = [(x, -z, y) for x, y, z in data['vertices']]
mesh = bpy.data.meshes.new('Coroa e raízes contínuas')
mesh.from_pydata(vertices, [], data['faces'].tolist())
mesh.update()

bm = bmesh.new()
bm.from_mesh(mesh)
bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
bm.to_mesh(mesh)
bm.free()

obj = bpy.data.objects.new('Molar ICON', mesh)
bpy.context.collection.objects.link(obj)
bpy.context.view_layer.objects.active = obj
obj.select_set(True)
if 0 < triangle_budget < len(mesh.polygons):
    reducer = obj.modifiers.new('Redução de faces', 'DECIMATE')
    reducer.ratio = triangle_budget / len(mesh.polygons)
    bpy.ops.object.modifier_apply(modifier=reducer.name)
for face in mesh.polygons:
    face.use_smooth = True

material = bpy.data.materials.new('Porcelana ICON')
material.use_nodes = True
shader = material.node_tree.nodes.get('Principled BSDF')
shader.inputs['Base Color'].default_value = (.89, .83, .72, 1)
shader.inputs['Roughness'].default_value = .28
shader.inputs['IOR'].default_value = 1.49
shader.inputs['Coat Weight'].default_value = .38
shader.inputs['Coat Roughness'].default_value = .22
if refined:
    shader.inputs['Base Color'].default_value = (.84, .745, .616, 1)
    shader.inputs['Roughness'].default_value = .224
    shader.inputs['Coat Weight'].default_value = .46
    shader.inputs['Coat Roughness'].default_value = .174
    shader.inputs['Transmission Weight'].default_value = .045
obj.data.materials.append(material)
bpy.ops.export_scene.gltf(filepath=str(Path(output)), export_format='GLB', export_texcoords=False)
print(f'{len(mesh.vertices)} vertices, {len(mesh.polygons)} faces')
