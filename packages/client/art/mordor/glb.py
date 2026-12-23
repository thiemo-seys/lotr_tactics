import json
import struct

import numpy as np

VERTICES, INDICES = 34962, 34963
FLOAT, UINT, USHORT, SHORT = 5126, 5125, 5123, 5122
REACH = 128
LAYOUT = {
    "uv": ("TEXCOORD_0", "VEC2", USHORT, "<u2", 65535),
    "uv1": ("TEXCOORD_1", "VEC2", USHORT, "<u2", 65535),
    "pivot": ("_PIVOT", "VEC4", SHORT, "<i2", 32767 / REACH),
    "size": ("_SIZE", "VEC4", SHORT, "<i2", 32767 / REACH),
}


def padded(blob, filler):
    return blob + filler * (-len(blob) % 4)


def write(path, meshes, mirror):
    blob = b""
    views, accessors, nodes, materials, shapes = [], [], [], [], []

    def put(values, target, kind, component):
        nonlocal blob
        blob = padded(blob, b"\0")
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": values.nbytes, "target": target})
        blob += values.tobytes()
        count = values.size if kind == "SCALAR" else len(values)
        accessor = {"bufferView": len(views) - 1, "componentType": component, "count": count, "type": kind}
        if kind == "VEC3":
            accessor |= {"min": values.min(0).tolist(), "max": values.max(0).tolist()}
        if component in (USHORT, SHORT) and kind != "SCALAR":
            accessor["normalized"] = True
        accessors.append(accessor)
        return len(accessors) - 1

    for mesh in meshes:
        points = np.round(mesh["v"] * 1024) / 1024
        attributes = {"POSITION": put(points.astype("<f4"), VERTICES, "VEC3", FLOAT)}
        for key, (name, kind, component, packing, scale) in LAYOUT.items():
            if key in mesh:
                attributes[name] = put(np.round(mesh[key] * scale).astype(packing), VERTICES, kind, component)
        small = len(points) < 65536
        faces = mesh["f"].astype("<u2" if small else "<u4").ravel()
        indices = put(faces, INDICES, "SCALAR", USHORT if small else UINT)
        materials.append({"name": mesh["material"], "doubleSided": True})
        primitive = {"attributes": attributes, "indices": indices, "material": len(materials) - 1}
        shapes.append({"name": mesh["name"], "primitives": [primitive]})
        nodes.append({"name": mesh["name"], "mesh": len(shapes) - 1})
    scene = list(range(len(nodes)))
    twins = []
    for index, mesh in enumerate(meshes):
        if not mesh.get("once"):
            twins.append(len(nodes))
            nodes.append({"name": f"{mesh['name']}-behind-you", "mesh": index})
    scene.append(len(nodes))
    nodes.append({"name": "behind-you", "scale": [1, 1, -1], "translation": [0, 0, 2 * mirror], "children": twins})
    blob = padded(blob, b"\0")
    document = {
        "asset": {"version": "2.0"},
        "scene": 0,
        "scenes": [{"nodes": scene}],
        "nodes": nodes,
        "meshes": shapes,
        "materials": materials,
        "accessors": accessors,
        "bufferViews": views,
        "buffers": [{"byteLength": len(blob)}],
    }
    text = padded(json.dumps(document).encode(), b" ")
    header = struct.pack("<III", 0x46546C67, 2, 28 + len(text) + len(blob))
    chunks = struct.pack("<II", len(text), 0x4E4F534A) + text + struct.pack("<II", len(blob), 0x004E4942) + blob
    with open(path, "wb") as file:
        file.write(header + chunks)
