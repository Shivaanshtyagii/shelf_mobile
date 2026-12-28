/**
 * Writes a PDF with one JPEG per page, straight to wherever `write` puts it. A JPEG goes in as it is,
 * so only one page is ever in memory and nothing is compressed twice.
 */
type Write = (bytes: Uint8Array) => Promise<void> | void;

const longEdge = 792; // Points, the long side of a Letter page. The website uses the same size.

function ascii(text: string) {
  return Uint8Array.from(text, character => character.charCodeAt(0));
}

/** Size and colours from a JPEG's frame header. */
export function jpegInfo(bytes: Uint8Array) {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return undefined;
  for (let at = 2; at + 9 < bytes.length;) {
    if (bytes[at] !== 0xff) return undefined;
    const marker = bytes[at + 1];
    if (marker === 0xff) { at++; continue; }
    const length = bytes[at + 2] * 256 + bytes[at + 3];
    // Every start-of-frame marker, which leaves out the tables that share its range.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      const height = bytes[at + 5] * 256 + bytes[at + 6], width = bytes[at + 7] * 256 + bytes[at + 8], components = bytes[at + 9];
      return width && height ? { width, height, components } : undefined;
    }
    at += 2 + length;
  }
}

export async function writePdf(pages: number, page: (index: number) => Promise<Uint8Array>, write: Write) {
  const offsets: number[] = [];
  let length = 0;
  const put = async (part: string | Uint8Array) => {
    const bytes = typeof part === "string" ? ascii(part) : part;
    length += bytes.length;
    await write(bytes);
  };
  const object = async (...parts: (string | Uint8Array)[]) => {
    offsets.push(length);
    await put(`${offsets.length} 0 obj\n`);
    for (const part of parts) await put(part);
    await put("\nendobj\n");
  };

  await put("%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n");
  await object("<</Type/Catalog/Pages 2 0 R>>");
  // Three objects per page: the page, its instructions and its picture.
  await object(`<</Type/Pages/Count ${pages}/Kids[${Array.from({ length: pages }, (_, index) => `${3 + index * 3} 0 R`).join(" ")}]>>`);
  for (let index = 0; index < pages; index++) {
    const jpeg = await page(index);
    const info = jpegInfo(jpeg);
    if (!info) throw new Error("A page couldn't be read.");
    const scale = longEdge / Math.max(info.width, info.height);
    const width = (info.width * scale).toFixed(2), height = (info.height * scale).toFixed(2);
    const own = 3 + index * 3, draw = `q ${width} 0 0 ${height} 0 0 cm /P Do Q`;
    const space = { 1: "DeviceGray", 4: "DeviceCMYK" }[info.components] ?? "DeviceRGB";
    await object(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${width} ${height}]/Resources<</XObject<</P ${own + 2} 0 R>>>>/Contents ${own + 1} 0 R>>`);
    await object(`<</Length ${draw.length}>>\nstream\n${draw}\nendstream`);
    await object(`<</Type/XObject/Subtype/Image/Width ${info.width}/Height ${info.height}/ColorSpace/${space}/BitsPerComponent 8/Filter/DCTDecode/Length ${jpeg.length}>>\nstream\n`, jpeg, "\nendstream");
  }
  const table = length;
  await put(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${offsets.map(offset => String(offset).padStart(10, "0") + " 00000 n \n").join("")}`);
  await put(`trailer\n<</Size ${offsets.length + 1}/Root 1 0 R>>\nstartxref\n${table}\n%%EOF\n`);
  return length;
}
