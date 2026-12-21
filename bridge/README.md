# Local assist bridge

Optional helper for area-select natural-language editing (PRD §7.3, v0.3).
Run `npm run assist-bridge` on your own Mac. It listens on 127.0.0.1 only,
prints a one-time token, and runs the Claude Code CLI (`claude -p`) once per
request with no tools. Paste the token into the editor's settings.

Written in TypeScript with erasable syntax only, so Node runs it directly
(no build step, no npm dependencies). Owner: Dev.
