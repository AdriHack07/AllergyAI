/**
 * AAI-021: removes all metadata from a JPEG without a native module, before it leaves the
 * device. Only the segments needed to decode the picture are kept (an allow-list), so EXIF
 * (with GPS), XMP, IPTC, ICC profiles, thumbnails, comments and anything after the
 * end-of-image marker (e.g. extra pictures or video appended by phone cameras) are dropped.
 *
 * Rotation: phones store "turn this by 90°" in EXIF, which is removed here. The pixels are
 * not rotated; the EXIF orientation (1–8, 1 = upright) is returned so a caller can rotate.
 */
import { err, ok, type Result } from "./result.js";

export type JpegError = "not_jpeg" | "malformed";

export interface StrippedJpeg {
  readonly bytes: Uint8Array;
  /** EXIF orientation of the input, 1–8. */
  readonly orientation: number;
}

const SOI = 0xd8;
const EOI = 0xd9;
const SOS = 0xda;
const APP1 = 0xe1;
/** Adobe colour-transform marker: decoders need it for CMYK and some RGB files. */
const APP14 = 0xee;

/** Frame headers (SOF0–15, which includes DHT and DAC), tables and scan headers. */
const isImageData = (m: number) =>
  (m >= 0xc0 && m <= 0xcf && m !== 0xc8) || (m >= SOS && m <= 0xdf);
/** APPn, JPEG extensions and comments. */
const isMetadata = (m: number) => m >= 0xe0 && m <= 0xfe;
const isFrame = (m: number) =>
  m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc;

const startsWith = (bytes: Uint8Array, text: string) =>
  Array.from(text).every((c, i) => bytes[i] === c.charCodeAt(0));

/** The orientation tag of an EXIF APP1 payload; 1 when absent or unreadable. */
function orientationOf(payload: Uint8Array): number | null {
  if (!startsWith(payload, "Exif\0\0")) return null;
  const tiff = payload.subarray(6);
  const view = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength);
  const little = startsWith(tiff, "II");
  if ((!little && !startsWith(tiff, "MM")) || tiff.length < 8) return 1;
  const ifd = view.getUint32(4, little);
  if (ifd + 2 > tiff.length) return 1;
  const count = view.getUint16(ifd, little);
  for (let i = 0; i < count; i++) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > tiff.length) return 1;
    if (view.getUint16(entry, little) !== 0x0112) continue;
    const value = view.getUint16(entry + 8, little);
    return value >= 1 && value <= 8 ? value : 1;
  }
  return 1;
}

/** Index of the next marker after entropy-coded data, or -1 if the data just ends. */
function endOfScan(input: Uint8Array, from: number): number {
  for (
    let i = input.indexOf(0xff, from);
    i >= 0;
    i = input.indexOf(0xff, i + 1)
  ) {
    const next = input[i + 1];
    if (next === undefined) return -1;
    // FF00 is a literal FF, FFD0–D7 are restart markers, FFFF is padding.
    if (next === 0x00 || next === 0xff || (next >= 0xd0 && next <= 0xd7))
      continue;
    return i;
  }
  return -1;
}

export function stripJpegMetadata(
  input: Uint8Array,
): Result<StrippedJpeg, JpegError> {
  if (input[0] !== 0xff || input[1] !== SOI) return err("not_jpeg");
  const kept: Uint8Array[] = [input.subarray(0, 2)];
  let orientation: number | null = null;
  let frame = false;
  let scan = false;
  let at = 2;
  while (at < input.length) {
    if (input[at] !== 0xff) return err("malformed");
    while (input[at + 1] === 0xff) at++; // fill bytes
    const marker = input[at + 1];
    if (marker === undefined) return err("malformed");
    if (marker === EOI) {
      if (!frame || !scan) return err("malformed");
      kept.push(Uint8Array.of(0xff, EOI));
      return ok({ bytes: concat(kept), orientation: orientation ?? 1 });
    }
    if (!isImageData(marker) && !isMetadata(marker)) return err("malformed");
    const high = input[at + 2];
    const low = input[at + 3];
    if (high === undefined || low === undefined) return err("malformed");
    const length = high * 256 + low; // counts itself, not the marker
    let end = at + 2 + length;
    if (length < 2 || end > input.length) return err("malformed");
    const payload = input.subarray(at + 4, end);
    if (marker === APP1) orientation ??= orientationOf(payload);
    if (marker === SOS) {
      scan = true;
      end = endOfScan(input, end);
      if (end < 0) return err("malformed");
    }
    frame ||= isFrame(marker);
    const adobe =
      marker === APP14 && length === 14 && startsWith(payload, "Adobe");
    if (isImageData(marker) || adobe) kept.push(input.subarray(at, end));
    at = end;
  }
  return err("malformed"); // no end-of-image marker: truncated
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}
