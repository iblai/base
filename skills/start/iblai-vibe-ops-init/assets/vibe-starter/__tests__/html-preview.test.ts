import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect, vi } from "vitest";
import { NextRequest } from "next/server";
import { HTML_PREVIEW_CSP } from "@iblai/iblai-js/security";
import { GET } from "../app/api/html-preview/route";
import { config, middleware } from "../middleware";

/**
 * The chat's canvas runs an HTML file from the agent in /api/html-preview, and
 * only when that answer carries the SDK's preview policy alone. Every way this
 * breaks is silent: the canvas shows the file's code instead, and `next dev`
 * (report-only) hides the middleware case entirely.
 */

const configureHtmlPreview = vi.hoisted(() => vi.fn());
vi.mock("@iblai/iblai-js/web-containers", () => ({ configureHtmlPreview }));

// The SDK builds the policy; what this app adds to it is what's under test.
type CspOptions = { connectSrc?: string[]; frameSrc?: string[] };
const applyCsp = vi.hoisted(() => vi.fn((_request: unknown, _options: CspOptions) => new Response(null)));
vi.mock("@iblai/iblai-js/security/next", () => ({ applyCsp }));

const runsOn = (path: string) => new RegExp(`^${config.matcher[0]}$`).test(path);

const cspOptions = () => {
  applyCsp.mockClear();
  middleware(new NextRequest("https://app.acme-demo.example/"));
  return applyCsp.mock.calls[0][1];
};

describe("html preview route", () => {
  it("answers with the preview policy alone, never stored", () => {
    const res = GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-security-policy")).toBe(HTML_PREVIEW_CSP);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});

describe("middleware", () => {
  it.each(["/api/html-preview", "/api/html-preview/"])("does not run on %s, so its policy is the only one", (path) => {
    expect(runsOn(path)).toBe(false);
  });

  it.each(["/", "/agents", "/api/admin/agents"])("still runs on %s", (path) => {
    expect(runsOn(path)).toBe(true);
  });

  it("lets the canvas read and frame shared files from storage", () => {
    const { connectSrc, frameSrc } = cspOptions();
    expect(connectSrc).toContain("https://*.s3.amazonaws.com");
    expect(frameSrc).toEqual(expect.arrayContaining(["blob:", "https://*.s3.amazonaws.com"]));
  });
});

describe("html preview frame", () => {
  it("registers /api/html-preview as the module loads", async () => {
    const { HTML_PREVIEW_FRAME_URL } = await import("../lib/iblai/html-preview-frame");
    expect(HTML_PREVIEW_FRAME_URL).toBe("/api/html-preview");
    expect(configureHtmlPreview).toHaveBeenCalledWith({ frameUrl: "/api/html-preview" });
  });

  it("is the providers file's first import, ahead of every listener", () => {
    const providers = readFileSync(resolve(__dirname, "../providers/iblai-providers.tsx"), "utf8");
    expect(providers.match(/^import\b[^;]*;/m)?.[0]).toBe('import "@/lib/iblai/html-preview-frame";');
  });
});
