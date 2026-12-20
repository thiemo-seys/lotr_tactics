import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { setBackLight, unitMaterial } from '../src/back-light.js';
import { ARENAS } from '../src/look.js';
import { backLightOf, compiled } from './back-light-stub.js';

describe("the units' back light (viewer-spec section 3, Arena, Back light)", () => {
  it("leaves a unit's material able to fade in one pass", () => {
    const material = new THREE.MeshStandardMaterial();
    unitMaterial(material);
    expect(material.transparent).toBe(true);
    expect(material.forceSinglePass).toBe(true);
  });

  it("adds the back light to a unit's colour before it is written", () => {
    const material = new THREE.MeshStandardMaterial();
    unitMaterial(material);
    const { fragmentShader } = compiled(material);
    expect(fragmentShader).toMatch(/uniform vec3 backColour;/);
    expect(fragmentShader.indexOf('outgoingLight += backColour')).toBeGreaterThan(-1);
    expect(fragmentShader.indexOf('outgoingLight += backColour')).toBeLessThan(fragmentShader.indexOf('#include <opaque_fragment>'));
  });

  it('is one colour for every unit, the arena set last, at its strength', () => {
    const { back, backStrength } = ARENAS.moria.lights;
    setBackLight(ARENAS.moria.lights);
    expect(backLightOf()).toEqual(new THREE.Color(back).multiplyScalar(backStrength));
    expect(backLightOf()).toBe(backLightOf());
  });
});
