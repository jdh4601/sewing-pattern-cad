// Only the font fixture test needs Node. The application uses browser types.
declare module 'node:fs' {
  export function readFileSync(path: string): Uint8Array;
}
