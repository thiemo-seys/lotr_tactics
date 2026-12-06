import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The cues that keep teams and changes from resting on colour alone (viewer-spec.md section 2, Never
// colour alone) are drawn by style.css, which is checked in a browser; this guards that they stay.
const CSS = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');

/** The declarations of the first rule whose selector is exactly `selector`. */
function rule(selector: string): string {
  const start = CSS.indexOf(`\n${selector} {`);
  expect(start, `no rule for ${selector}`).toBeGreaterThanOrEqual(0);
  return CSS.slice(start, CSS.indexOf('}', start));
}

describe('colour cues (viewer-spec.md section 2, Never colour alone)', () => {
  it("cuts the far side's health bar frame into a fork, which the near side's lacks", () => {
    expect(rule('.unit-label.team-B .frame')).toMatch(/clip-path: polygon\(0 0, 100% 0, calc\(100% - var\(--notch\)\) 50%, 100% 100%, 0 100%\)/);
    expect(CSS).not.toMatch(/\.unit-label(\.team-A)? \.frame \{[^}]*clip-path/);
  });

  it("keeps the far side's bars as long as the near side's", () => {
    expect(rule('.unit-label .frame')).toMatch(/width: 64px;/);
    expect(rule('.unit-label.team-B .frame')).toMatch(/width: calc\(64px \+ var\(--notch\)\);/);
  });

  it('points a changed stat up or down', () => {
    expect(rule('.uc-trend')).toMatch(/clip-path: polygon\(50% 0, 100% 100%, 0 100%\)/);
    expect(rule('.uc-trend.down')).toMatch(/clip-path: polygon\(0 0, 100% 0, 50% 100%\)/);
  });
});
