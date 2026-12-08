// For the copy of the study built with `build.mjs --json`: its models and arena are glTF in JSON,
// their binary data in a base64 data URI. A host whose security policy forbids fetching data URIs
// would refuse the loader's fetch of it, so the page fetches each file itself, decodes it into a
// binary glTF and puts that in three.js's file cache under the URL the loader will ask for.

import * as THREE from 'three';

/** Whether the files are shipped as JSON, as the build with --json writes them. */
export function shippedAsJson(url: string): boolean {
  return url.endsWith('.json');
}

/** Fetches `url`, reporting bytes received, and caches it as binary glTF for the loader. */
export async function preload(url: string, progress?: (loaded: number, total: number) => void): Promise<void> {
  const response = await fetch(url);
  if (!response.ok || response.body === null) throw new Error(`${url}: ${response.status}`);
  const total = Number(response.headers.get('Content-Length') ?? 0);
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    progress?.(loaded, total);
  }
  const text = new TextDecoder().decode(await new Blob(chunks as BlobPart[]).arrayBuffer());
  THREE.Cache.enabled = true;
  THREE.Cache.add(`file:${url}`, toGlb(JSON.parse(text) as Gltf));
}

interface Gltf {
  buffers?: { uri?: string; byteLength: number }[];
}

/** A glTF whose one buffer is a base64 data URI, as a .glb with that buffer as its binary chunk. */
function toGlb(gltf: Gltf): ArrayBuffer {
  let bin = new Uint8Array(0);
  const buffer = gltf.buffers?.[0];
  if (buffer?.uri !== undefined) {
    const base64 = buffer.uri.slice(buffer.uri.indexOf(',') + 1);
    const raw = atob(base64);
    bin = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bin[i] = raw.charCodeAt(i);
    delete buffer.uri;
  }
  const pad = (n: number) => (n + 3) & ~3;
  const json = new TextEncoder().encode(JSON.stringify(gltf));
  const jsonLength = pad(json.length);
  const binLength = pad(bin.length);
  const total = 12 + 8 + jsonLength + (bin.length > 0 ? 8 + binLength : 0);
  const out = new ArrayBuffer(total);
  const view = new DataView(out);
  const bytes = new Uint8Array(out);
  view.setUint32(0, 0x46546c67, true); // 'glTF'
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, jsonLength, true);
  view.setUint32(16, 0x4e4f534a, true); // 'JSON'
  bytes.set(json, 20);
  bytes.fill(0x20, 20 + json.length, 20 + jsonLength);
  if (bin.length > 0) {
    const at = 20 + jsonLength;
    view.setUint32(at, binLength, true);
    view.setUint32(at + 4, 0x004e4942, true); // 'BIN\0'
    bytes.set(bin, at + 8);
  }
  return out;
}
