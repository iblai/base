import { createHtmlPreviewResponse } from "@iblai/iblai-js/security";

// The page an HTML file from the agent runs in, inside the chat's canvas. It
// answers with a policy of its own that keeps the file away from the app and
// its cookies. middleware.ts must not match this path: its policy would
// replace this one, and the canvas would show the file's code instead.
export function GET() {
  return createHtmlPreviewResponse();
}
