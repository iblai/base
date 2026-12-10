import { configureHtmlPreview } from "@iblai/iblai-js/web-containers";

// Where the chat's canvas runs an HTML file from the agent: the route in
// app/api/html-preview/route.ts. Without it the canvas shows the file's code.
export const HTML_PREVIEW_FRAME_URL = "/api/html-preview";

// At load, not in an effect: this also puts the SDK's guard against a
// previewed page's messages ahead of every listener the app adds, so
// providers/iblai-providers.tsx imports this file first.
configureHtmlPreview({ frameUrl: HTML_PREVIEW_FRAME_URL });
