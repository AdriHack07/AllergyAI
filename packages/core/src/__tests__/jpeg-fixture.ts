/** A tiny generated JPEG (1×1, grey) with GPS EXIF, so tests need no real photo. */
const bytes = (text: string) => Array.from(text, (c) => c.charCodeAt(0));
const u16 = (n: number) => [n >> 8, n & 0xff];
const u32 = (n: number) => [...u16(n >>> 16), ...u16(n & 0xffff)];

export const segment = (marker: number, payload: number[]) => [
  0xff,
  marker,
  ...u16(payload.length + 2),
  ...payload,
];

const entry = (tag: number, type: number, count: number, value: number[]) => [
  ...u16(tag),
  ...u16(type),
  ...u32(count),
  ...value,
];

/** Big-endian TIFF: IFD0 has the orientation and a pointer to a GPS IFD. */
export function exifPayload(orientation: number): number[] {
  const gpsAt = 8 + 2 + 2 * 12 + 4;
  const latitudeAt = gpsAt + 2 + 2 * 12 + 4;
  return [
    ...bytes("Exif\0\0MM"),
    ...u16(42),
    ...u32(8),
    ...u16(2),
    ...entry(0x0112, 3, 1, [...u16(orientation), 0, 0]),
    ...entry(0x8825, 4, 1, u32(gpsAt)),
    ...u32(0),
    ...u16(2),
    ...entry(0x0001, 2, 2, [...bytes("N\0"), 0, 0]),
    ...entry(0x0002, 5, 3, u32(latitudeAt)),
    ...u32(0),
    // 48° 12' 30"
    ...[48, 1, 12, 1, 30, 1].flatMap(u32),
  ];
}

export interface FixtureParts {
  header: number[];
  tables: number[];
  scan: number[];
  end: number[];
}

/** The picture alone, split so tests can insert segments between the parts. */
export const picture: FixtureParts = {
  header: [0xff, 0xd8],
  tables: [
    ...segment(0xdb, [0, ...Array<number>(64).fill(1)]),
    ...segment(0xc0, [8, ...u16(1), ...u16(1), 1, 1, 0x11, 0]),
    ...segment(0xc4, [0x00, 1, ...Array<number>(15).fill(0), 0]),
    ...segment(0xc4, [0x10, 1, ...Array<number>(15).fill(0), 0]),
  ],
  scan: [...segment(0xda, [1, 1, 0, 0, 63, 0]), 0x3f],
  end: [0xff, 0xd9],
};

export const cleanJpeg = () =>
  Uint8Array.from([
    ...picture.header,
    ...picture.tables,
    ...picture.scan,
    ...picture.end,
  ]);

export const gpsJpeg = (orientation = 6) =>
  Uint8Array.from([
    ...picture.header,
    ...segment(0xe1, exifPayload(orientation)),
    ...picture.tables,
    ...picture.scan,
    ...picture.end,
  ]);

/** True if the ASCII text occurs anywhere in the data. */
export const containsText = (data: Uint8Array, text: string) =>
  String.fromCharCode(...data).includes(text);
