import os

import bpy
import numpy as np
from blend import bake, image, linear, save


class Tree:
    def __init__(self, mat):
        mat.use_nodes = True
        self.mat = mat
        self.nodes = mat.node_tree.nodes
        self.links = mat.node_tree.links
        self.bsdf = self.nodes['Principled BSDF']
        self.out = self.nodes['Material Output']
        self._coord = None

    def add(self, kind, **inputs):
        node = self.nodes.new(kind)
        for key, value in inputs.items():
            if key.startswith('_'):
                setattr(node, key[1:], value)
            elif hasattr(value, 'node'):
                self.links.new(value, node.inputs[key])
            else:
                node.inputs[key].default_value = value
        return node

    def coord(self):
        if self._coord is None:
            self._coord = self.nodes.new('ShaderNodeTexCoord').outputs['Object']
        return self._coord

    def noise(self, scale, detail=4.0, roughness=0.55, stretch=None):
        vector = self.coord()
        if stretch is not None:
            vector = self.add('ShaderNodeMapping', Vector=vector, Scale=stretch).outputs['Vector']
        return self.add('ShaderNodeTexNoise', Vector=vector, Scale=scale, Detail=detail,
                        Roughness=roughness).outputs['Fac']

    def ramp(self, value, lo, hi):
        node = self.add('ShaderNodeMapRange', Value=value)
        node.inputs['From Min'].default_value = lo
        node.inputs['From Max'].default_value = hi
        return node.outputs['Result']

    def mix(self, factor, a, b):
        node = self.add('ShaderNodeMix', _data_type='RGBA')
        for key, value in (('Factor', factor), ('A', a), ('B', b)):
            if hasattr(value, 'node'):
                self.links.new(value, node.inputs[key])
            else:
                node.inputs[key].default_value = value
        return node.outputs['Result']

    def lerp(self, factor, a, b):
        node = self.add('ShaderNodeMapRange', Value=factor)
        node.inputs['To Min'].default_value = a
        node.inputs['To Max'].default_value = b
        return node.outputs['Result']

    def add_values(self, a, b, op='ADD'):
        node = self.add('ShaderNodeMath', _operation=op)
        for i, value in enumerate((a, b)):
            if hasattr(value, 'node'):
                self.links.new(value, node.inputs[i])
            else:
                node.inputs[i].default_value = value
        return node.outputs['Value']

    def bump(self, height, strength, distance):
        node = self.add('ShaderNodeBump', Height=height, Strength=strength, Distance=distance)
        if self.bsdf.inputs['Normal'].is_linked:
            self.links.new(self.bsdf.inputs['Normal'].links[0].from_socket, node.inputs['Normal'])
        self.links.new(node.outputs['Normal'], self.bsdf.inputs['Normal'])
        return node

    def set(self, socket, value):
        if hasattr(value, 'node'):
            self.links.new(value, self.bsdf.inputs[socket])
        else:
            self.bsdf.inputs[socket].default_value = value


def rgba(hexa, scale=1.0):
    r, g, b, a = linear(hexa)
    return (r * scale, g * scale, b * scale, 1.0)


def leather(name, hexa, rough=0.55, grain=700.0, scuff=0.35, seed=0.0):
    t = Tree(bpy.data.materials.new(name))
    big = t.ramp(t.noise(3.5 + seed, 5), 0.3, 0.7)
    colour = t.mix(big, rgba(hexa, 0.72), rgba(hexa, 1.18))
    wear = t.ramp(t.noise(26 + seed, 6, 0.6), 0.6, 0.68)
    colour = t.mix(t.add_values(wear, scuff, 'MULTIPLY'), colour, rgba(hexa, 1.7))
    t.set('Base Color', colour)
    t.set('Roughness', t.add_values(t.lerp(big, rough - 0.08, rough + 0.08), t.add_values(wear, 0.18, 'MULTIPLY')))
    cells = t.add('ShaderNodeTexVoronoi', Vector=t.coord(), Scale=grain, _feature='F1')
    t.bump(cells.outputs['Distance'], 0.22, 0.0005)
    t.bump(t.noise(160, 6, 0.7), 0.12, 0.002)
    return t.mat


def cloth(name, hexa, rough=0.88, weave=260.0, fuzz=0.06):
    t = Tree(bpy.data.materials.new(name))
    big = t.ramp(t.noise(2.6, 4), 0.3, 0.7)
    fine = t.ramp(t.noise(90, 3), 0.25, 0.75)
    colour = t.mix(big, rgba(hexa, 0.8), rgba(hexa, 1.12))
    colour = t.mix(t.add_values(fine, fuzz, 'MULTIPLY'), colour, rgba(hexa, 1.45))
    t.set('Base Color', colour)
    t.set('Roughness', rough)
    t.set('Sheen Weight', 0.35)
    warp = t.add('ShaderNodeTexWave', Vector=t.coord(), Scale=weave, Distortion=0.6, _bands_direction='X')
    weft = t.add('ShaderNodeTexWave', Vector=t.coord(), Scale=weave, Distortion=0.6, _bands_direction='Z')
    t.bump(t.add_values(warp.outputs['Fac'], weft.outputs['Fac'], 'MULTIPLY'), 0.18, 0.0006)
    t.bump(t.noise(420, 2), 0.1, 0.0008)
    return t.mat


def steel(name, hexa=0xA9AEB4, rough=0.24):
    t = Tree(bpy.data.materials.new(name))
    pits = t.ramp(t.noise(140, 8, 0.7), 0.45, 0.75)
    t.set('Base Color', t.mix(pits, rgba(hexa, 0.78), rgba(hexa, 1.0)))
    t.set('Metallic', 1.0)
    scratches = t.ramp(t.noise(90, 10, 0.75, stretch=(1, 1, 18)), 0.5, 0.7)
    t.set('Roughness', t.lerp(scratches, rough - 0.06, rough + 0.16))
    t.bump(t.noise(600, 4), 0.04, 0.0003)
    return t.mat


def wood(name, hexa=0x3A2618):
    t = Tree(bpy.data.materials.new(name))
    grain = t.ramp(t.noise(30, 8, 0.65, stretch=(28, 28, 1.2)), 0.35, 0.7)
    t.set('Base Color', t.mix(grain, rgba(hexa, 0.7), rgba(hexa, 1.25)))
    t.set('Roughness', t.lerp(grain, 0.5, 0.66))
    t.bump(grain, 0.25, 0.001)
    return t.mat


def painted(name, rough=0.5, pores=1800.0):
    t = Tree(bpy.data.materials.new(name))
    colour = t.add('ShaderNodeVertexColor', _layer_name='paint').outputs['Color']
    t.set('Base Color', colour)
    gloss = t.add('ShaderNodeVertexColor', _layer_name='rough').outputs['Color']
    t.set('Roughness', t.add('ShaderNodeSeparateColor', Color=gloss).outputs['Red'])
    cells = t.add('ShaderNodeTexVoronoi', Vector=t.coord(), Scale=pores, _feature='F1')
    t.bump(cells.outputs['Distance'], 0.1, 0.00025)
    t.bump(t.noise(260, 6, 0.6), 0.06, 0.0006)
    return t.mat


def flat(name, hexa, rough=0.6, metal=0.0):
    t = Tree(bpy.data.materials.new(name))
    t.set('Base Color', rgba(hexa))
    t.set('Roughness', rough)
    t.set('Metallic', metal)
    return t.mat


def colour_layer(obj, name, colours):
    data = obj.data
    layer = data.color_attributes.new(name, 'FLOAT_COLOR', 'POINT')
    values = np.ones((len(data.vertices), 4), np.float32)
    values[:, :3] = colours
    layer.data.foreach_set('color', values.ravel())
    return layer


def emit(materials, socket):
    saved = []
    for mat in materials:
        tree = mat.node_tree
        bsdf = tree.nodes['Principled BSDF']
        out = tree.nodes['Material Output']
        glow = tree.nodes.new('ShaderNodeEmission')
        source = bsdf.inputs[socket]
        if source.is_linked:
            tree.links.new(source.links[0].from_socket, glow.inputs['Color'])
        else:
            value = source.default_value
            glow.inputs['Color'].default_value = tuple(value) if hasattr(value, '__len__') else (value, value, value,
                                                                                                    1.0)
        tree.links.new(glow.outputs['Emission'], out.inputs['Surface'])
        saved.append((tree, bsdf, out, glow))
    return saved


def restore(saved):
    for tree, bsdf, out, glow in saved:
        tree.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
        tree.nodes.remove(glow)


def materials_of(objs):
    seen = []
    for obj in objs:
        for slot in obj.material_slots:
            if slot.material and slot.material not in seen:
                seen.append(slot.material)
    return seen


def hide_from_rays(obj, hidden=True):
    for key in ('visible_diffuse', 'visible_glossy', 'visible_transmission', 'visible_volume_scatter',
                'visible_shadow'):
        setattr(obj, key, not hidden)


def read(img):
    w, h = img.size
    out = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(out)
    return out.reshape(h, w, 4)


def bake_set(name, low, highs, size, folder, extrusion=0.012, distance=0.04, ao_samples=24, ao=True):
    materials = materials_of(highs)
    holder = bpy.data.materials.new(f'{name}-bake')
    holder.use_nodes = True
    count = max(1, len(low.material_slots))
    low.data.materials.clear()
    for _ in range(count):
        low.data.materials.append(holder)
    hide_from_rays(low)
    maps = {}
    for key, socket, data in (('colour', 'Base Color', False), ('rough', 'Roughness', True),
                              ('metal', 'Metallic', True)):
        img = image(f'{name}-{key}', size, data=data)
        saved = emit(materials, socket)
        bake(low, highs, 'EMIT', img, samples=4, extrusion=extrusion, distance=distance)
        restore(saved)
        maps[key] = img
    maps['normal'] = bake(low, highs, 'NORMAL', image(f'{name}-normal', size, data=True), samples=4,
                          extrusion=extrusion, distance=distance)
    if ao:
        maps['ao'] = bake(low, highs, 'AO', image(f'{name}-ao', size, data=True), samples=ao_samples,
                          extrusion=extrusion, distance=distance)
    hide_from_rays(low, False)
    orm = np.ones(read(maps['rough']).shape, np.float32)
    orm[..., 0] = read(maps['ao'])[..., 0] if ao else 1.0
    orm[..., 1] = read(maps['rough'])[..., 0]
    orm[..., 2] = read(maps['metal'])[..., 0]
    packed = image(f'{name}-orm', size, data=True)
    packed.pixels.foreach_set(orm.ravel())
    packed.update()
    paths = {}
    for key, img in (('colour', maps['colour']), ('orm', packed), ('normal', maps['normal'])):
        paths[key] = save(img, os.path.join(folder, f'{name}-{key}.png'))
    low.data.materials.clear()
    low.data.polygons.foreach_set('material_index', np.zeros(len(low.data.polygons), np.int32))
    return paths


def textured(name, paths, alpha=False, double=False):
    mat = bpy.data.materials.new(name)
    t = Tree(mat)
    colour = t.add('ShaderNodeTexImage', _image=bpy.data.images.load(paths['colour']))
    t.links.new(colour.outputs['Color'], t.bsdf.inputs['Base Color'])
    if alpha:
        clip = t.add('ShaderNodeMath', _operation='GREATER_THAN', Value=colour.outputs['Alpha'])
        clip.inputs[1].default_value = alpha
        t.links.new(clip.outputs['Value'], t.bsdf.inputs['Alpha'])
    if 'orm' in paths:
        orm_image = bpy.data.images.load(paths['orm'])
        orm_image.colorspace_settings.name = 'Non-Color'
        orm = t.add('ShaderNodeTexImage', _image=orm_image)
        split = t.add('ShaderNodeSeparateColor', Color=orm.outputs['Color'])
        t.links.new(split.outputs['Green'], t.bsdf.inputs['Roughness'])
        t.links.new(split.outputs['Blue'], t.bsdf.inputs['Metallic'])
        group = occlusion_group()
        settings = t.nodes.new('ShaderNodeGroup')
        settings.node_tree = group
        t.links.new(split.outputs['Red'], settings.inputs['Occlusion'])
    else:
        t.set('Roughness', paths.get('rough', 0.5))
    if 'specular' in paths:
        t.set('Specular IOR Level', paths['specular'])
    if 'normal' in paths:
        normal_image = bpy.data.images.load(paths['normal'])
        normal_image.colorspace_settings.name = 'Non-Color'
        normal = t.add('ShaderNodeTexImage', _image=normal_image)
        bend = t.add('ShaderNodeNormalMap', Color=normal.outputs['Color'])
        t.links.new(bend.outputs['Normal'], t.bsdf.inputs['Normal'])
    mat.use_backface_culling = not double
    return mat


def occlusion_group():
    group = bpy.data.node_groups.get('glTF Material Output')
    if group is None:
        group = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
        group.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
        group.interface.new_socket('Thickness', in_out='INPUT', socket_type='NodeSocketFloat')
    return group

