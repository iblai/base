import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve, join } from "path";

/**
 * Chrome 160 breaks media subscription on livekit-client < 2.22.3
 * (iblai/base#332). Ensure both package.json and pnpm-lock.yaml stay
 * on a compatible release.
 */

const projectRoot = resolve(__dirname, "..");

function parseSemver(version: string): [number, number, number] {
  const match = version.match(/(\d+)\.(\d+)\.(\d+)/);
  if (!match) {
    throw new Error(`Could not parse semver from "${version}"`);
  }
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function isAtLeast(
  actual: [number, number, number],
  min: [number, number, number],
): boolean {
  for (let i = 0; i < 3; i++) {
    if (actual[i] !== min[i]) return actual[i] > min[i];
  }
  return true;
}

const MIN_VERSION: [number, number, number] = [2, 22, 3];

describe("livekit-client Chrome 160 compatibility", () => {
  it("declares livekit-client >= 2.22.3 in package.json", () => {
    const pkg = JSON.parse(
      readFileSync(join(projectRoot, "package.json"), "utf8"),
    );
    const spec: string | undefined = pkg.dependencies?.["livekit-client"];
    expect(spec).toBeDefined();
    expect(
      isAtLeast(parseSemver(spec!), MIN_VERSION),
      `Expected livekit-client >= 2.22.3 in package.json, got "${spec}"`,
    ).toBe(true);
  });

  it("locks livekit-client >= 2.22.3 in pnpm-lock.yaml", () => {
    const lockfile = readFileSync(join(projectRoot, "pnpm-lock.yaml"), "utf8");
    const match = lockfile.match(
      /^\s+livekit-client:\s*\n\s+specifier:\s*\S+\s*\n\s+version:\s*([0-9]+\.[0-9]+\.[0-9]+)/m,
    );
    expect(match, "livekit-client entry not found in pnpm-lock.yaml").not.toBeNull();
    const locked = match![1];
    expect(
      isAtLeast(parseSemver(locked), MIN_VERSION),
      `Expected locked livekit-client >= 2.22.3 in pnpm-lock.yaml, got "${locked}"`,
    ).toBe(true);
  });
});
