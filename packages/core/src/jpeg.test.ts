import { describe, expect, it } from "vitest";
import {
  cleanJpeg,
  containsText,
  exifPayload,
  gpsJpeg,
  picture,
  segment,
} from "./__tests__/jpeg-fixture.js";
import { stripJpegMetadata } from "./jpeg.js";

const text = (s: string) => Array.from(s, (c) => c.charCodeAt(0));
const jpeg = (...parts: number[][]) => Uint8Array.from(parts.flat());
const { header, tables, scan, end } = picture;

describe("stripJpegMetadata", () => {
  it("removes GPS EXIF and returns the orientation", () => {
    const input = gpsJpeg(6);
    expect(containsText(input, "Exif")).toBe(true);
    expect(stripJpegMetadata(input)).toEqual({
      ok: true,
      value: { bytes: cleanJpeg(), orientation: 6 },
    });
  });

  it("removes XMP, IPTC, ICC, JFIF, comments and everything after the end", () => {
    const input = jpeg(
      header,
      segment(0xe0, text("JFIF\0 thumbnail")),
      segment(0xe1, text("http://ns.adobe.com/xap/1.0/\0<gps/>")),
      segment(0xe2, text("ICC_PROFILE\0secret")),
      segment(0xed, text("Photoshop 3.0\0secret")),
      segment(0xfe, text("secret")),
      tables,
      scan,
      segment(0xfe, text("between scans")),
      [0xff], // fill byte before the marker
      end,
      text("trailing secret"),
      [...gpsJpeg()],
    );
    expect(stripJpegMetadata(input)).toEqual({
      ok: true,
      value: { bytes: cleanJpeg(), orientation: 1 },
    });
  });

  it("keeps several scans, stuffed bytes, restart markers and the Adobe marker", () => {
    const adobe = segment(0xee, [...text("Adobe"), 0, 100, 0, 0, 0, 0, 1]);
    const data = [0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56];
    const input = jpeg(header, adobe, tables, scan, data, scan, data, end);
    const result = stripJpegMetadata(input);
    expect(result.ok && result.value.bytes).toEqual(input);
  });

  it("reads little-endian orientation and ignores broken or out-of-range EXIF", () => {
    const little = text("Exif\0\0II*\0\x08\0\0\0\x01\0");
    const tag = [0x12, 0x01, 3, 0, 1, 0, 0, 0, 8, 0, 0, 0];
    const orientationOf = (payload: number[]) => {
      const r = stripJpegMetadata(
        jpeg(header, segment(0xe1, payload), tables, scan, end),
      );
      return r.ok ? r.value.orientation : null;
    };
    expect(orientationOf([...little, ...tag])).toBe(8);
    expect(orientationOf(exifPayload(9))).toBe(1);
    expect(orientationOf(exifPayload(3).slice(0, 20))).toBe(1);
    expect(orientationOf(text("Exif\0\0nonsense"))).toBe(1);
  });

  it("rejects anything that isn't a JPEG", () => {
    for (const input of [[], [0xff], text("\x89PNG\r\n"), text("GIF89a")])
      expect(stripJpegMetadata(Uint8Array.from(input))).toEqual({
        ok: false,
        error: "not_jpeg",
      });
  });

  it.each([
    ["only a start marker", [header]],
    ["no end marker", [header, tables, scan]],
    ["no frame or scan", [header, end]],
    ["no scan", [header, tables, end]],
    ["junk between segments", [header, [0x00], tables, scan, end]],
    ["a segment past the end", [header, [0xff, 0xe1, 0xff, 0xff, 1]]],
    ["an impossible length", [header, [0xff, 0xdb, 0, 1], tables, scan, end]],
    ["a cut-off length", [header, [0xff, 0xdb, 0]]],
    ["an unknown marker", [header, [0xff, 0x02, 0, 2], tables, scan, end]],
    ["a second start marker", [header, header, tables, scan, end]],
  ])("rejects a file with %s", (_name, parts) => {
    expect(stripJpegMetadata(jpeg(...parts))).toEqual({
      ok: false,
      error: "malformed",
    });
  });

  it("never throws on any truncation", () => {
    const input = gpsJpeg();
    for (let n = 0; n < input.length; n++)
      expect(stripJpegMetadata(input.subarray(0, n)).ok).toBe(false);
  });
});
