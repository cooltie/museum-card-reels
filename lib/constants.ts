// Cards render at 1080px wide. An image whose shorter side is well under
// that gets visibly blurry if stretched/cropped to fill its band or the
// full frame — below this floor we show it at its natural size instead
// (letterboxed on the card's bg color) rather than upscaling it.
//
// No server-only deps (unlike lib/images.ts, which pulls in sharp) so both
// server code and the client-side review preview can import it.
export const MIN_DIMENSION = 480;
