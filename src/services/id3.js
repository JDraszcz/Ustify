// Parseur ID3v2 minimal (sans dépendance) : extrait titre, artiste et pochette
// d'un fichier audio (mp3/flac via tags, etc.). Repli : nom de fichier.

function readSyncsafe(b, o) {
  return (b[o] << 21) | (b[o + 1] << 14) | (b[o + 2] << 7) | b[o + 3];
}

function decodeText(d) {
  if (!d.length) return "";
  const enc = d[0];
  const bytes = d.subarray(1);
  if (enc === 1 || enc === 2) {
    // UTF-16 (BOM géré grossièrement)
    let s = "";
    for (let i = 0; i + 1 < bytes.length; i += 2) {
      const c = enc === 2 ? bytes[i + 1] | (bytes[i] << 8) : (bytes[i] << 8) | bytes[i + 1];
      if (c) s += String.fromCharCode(c);
    }
    return s.replace(/\0+$/, "").trim();
  }
  try {
    return new TextDecoder(enc === 3 ? "utf-8" : "latin1")
      .decode(bytes)
      .replace(/\0+$/, "")
      .trim();
  } catch (e) {
    return "";
  }
}

function parsePicture(d, ver) {
  try {
    const enc = d[0];
    let mime;
    let o;
    if (ver === 2) {
      mime = "image/" + String.fromCharCode(d[1], d[2], d[3]);
      o = 4;
    } else {
      let e = 1;
      while (d[e] !== 0 && e < d.length) e++;
      mime = new TextDecoder("latin1").decode(d.subarray(1, e));
      o = e + 1;
    }
    o += 1; // type d'image
    if (ver !== 2) {
      while (d[o] !== 0 && o < d.length) o++; // description
      o++;
      if (enc === 1 || enc === 2) o++; // terminateur UTF-16
    }
    const data = d.subarray(o);
    if (!data.length) return null;
    return new Blob([data], { type: mime || "image/jpeg" });
  } catch (e) {
    return null;
  }
}

export async function parseAudioMetadata(file) {
  const out = { title: "", artist: "", coverBlob: null };
  try {
    const size = Math.min(file.size, 10 * 1024 * 1024);
    const buf = new Uint8Array(await file.slice(0, size).arrayBuffer());
    if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) {
      // "ID3"
      const ver = buf[3];
      const tagSize = readSyncsafe(buf, 6);
      let o = 10;
      const end = Math.min(10 + tagSize, buf.length);
      while (o < end - 10) {
        let id;
        let fsize;
        if (ver === 2) {
          id = String.fromCharCode(buf[o], buf[o + 1], buf[o + 2]);
          fsize = (buf[o + 3] << 16) | (buf[o + 4] << 8) | buf[o + 5];
          o += 6;
        } else {
          id = String.fromCharCode(buf[o], buf[o + 1], buf[o + 2], buf[o + 3]);
          fsize =
            ver === 4
              ? readSyncsafe(buf, o + 4)
              : (buf[o + 4] << 24) | (buf[o + 5] << 16) | (buf[o + 6] << 8) | buf[o + 7];
          o += 10;
        }
        if (!id.replace(/\0/g, "").length || fsize <= 0 || o + fsize > buf.length) break;
        const data = buf.subarray(o, o + fsize);
        if (id === "TIT2" || id === "TT2") out.title = decodeText(data);
        else if (id === "TPE2" || id === "TP2") out.artist = decodeText(data);
        else if (id === "APIC" || id === "PIC") out.coverBlob = parsePicture(data, ver);
        o += fsize;
      }
    }
  } catch (e) { /* non bloquant : on ignore */ }
  return out;
}
