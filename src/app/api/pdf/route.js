import { requireUser } from "@/lib/serverAuth";
import { createPDFServices, bufferToStream, streamToBuffer } from "@/lib/adobe";
import { extractToMarkdown } from "@/lib/pdfMarkdown";
import { v2 as cloudinary } from "cloudinary";
import {
  MimeType,
  OCRJob,
  OCRParams,
  OCRSupportedLocale,
  CompressPDFJob,
  CompressPDFParams,
  CompressionLevel,
  CombinePDFJob,
  CombinePDFParams,
  CombinePDFResult,
  SplitPDFJob,
  SplitPDFParams,
  SplitPDFResult,
  PageRanges,
  ExportPDFJob,
  ExportPDFParams,
  ExportPDFResult,
  ExportPDFTargetFormat,
  ExportPDFToImagesJob,
  ExportPDFToImagesParams,
  ExportPDFToImagesResult,
  ExportPDFToImagesOutputType,
  ExportPDFToImagesTargetFormat,
  ExtractPDFJob,
  ExtractPDFParams,
  ExtractPDFResult,
  ExtractElementType,
  CreatePDFJob,
  CreatePDFResult,
  HTMLToPDFJob,
  HTMLToPDFResult,
  OCRResult,
  CompressPDFResult,
  ServiceUsageError,
  ServiceApiError,
} from "@adobe/pdfservices-node-sdk";

export const runtime = "nodejs";
export const maxDuration = 60;

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// Por encima de esto la respuesta se sube a Cloudinary (Vercel corta en ~4,5 MB)
const INLINE_LIMIT = 3 * 1024 * 1024;
const MAX_INPUT = 100 * 1024 * 1024;

const EXT_MIME = {
  pdf: MimeType.PDF,
  doc: MimeType.DOC,
  docx: MimeType.DOCX,
  ppt: MimeType.PPT,
  pptx: MimeType.PPTX,
  xls: MimeType.XLS,
  xlsx: MimeType.XLSX,
  rtf: MimeType.RTF,
  txt: MimeType.TXT,
  jpg: MimeType.JPEG,
  jpeg: MimeType.JPEG,
  png: MimeType.PNG,
  gif: MimeType.GIF,
  bmp: MimeType.BMP,
  tif: MimeType.TIFF,
  tiff: MimeType.TIFF,
};
const OUT_EXT = {
  [MimeType.PDF]: "pdf",
  [MimeType.DOCX]: "docx",
  [MimeType.XLSX]: "xlsx",
  [MimeType.PPTX]: "pptx",
  [MimeType.RTF]: "rtf",
  [MimeType.JPEG]: "jpg",
  [MimeType.PNG]: "png",
  "image/jpg": "jpg",
};

const extOf = (name = "") => name.split(".").pop()?.toLowerCase() ?? "";
const baseOf = (name = "documento") =>
  name.replace(/\.[^.]+$/, "").replace(/[^\w\-áéíóúñÁÉÍÓÚÑ ]+/g, "_").slice(0, 80) ||
  "documento";

const fail = (message, status = 400) =>
  Response.json({ error: message }, { status });

// "1-3, 5, 8-" → PageRanges
function parseRanges(text) {
  const ranges = new PageRanges();
  const parts = String(text || "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (!parts.length) throw new Error("Indica las páginas, por ejemplo 1-3, 5");
  for (const part of parts) {
    const m = part.match(/^(\d+)\s*(?:-\s*(\d*))?$/);
    if (!m) throw new Error(`Rango de páginas no válido: "${part}"`);
    const start = Number(m[1]);
    if (start < 1) throw new Error("Las páginas empiezan en 1");
    if (m[2] === undefined) ranges.addSinglePage(start);
    else if (m[2] === "") ranges.addAllFrom(start);
    else {
      const end = Number(m[2]);
      if (end < start) throw new Error(`Rango invertido: "${part}"`);
      ranges.addRange(start, end);
    }
  }
  return ranges;
}

// Lee los archivos: directos en el formulario o subidos antes a Cloudinary
async function readInputs(form, uid) {
  const inputs = [];
  for (const file of form.getAll("files")) {
    if (typeof file === "string") continue;
    inputs.push({ name: file.name, buffer: Buffer.from(await file.arrayBuffer()) });
  }
  const refs = JSON.parse(form.get("refs") || "[]");
  const prefix = `fasttools/${uid}/pdf/in-`;
  for (const ref of refs) {
    if (typeof ref?.publicId !== "string" || !ref.publicId.startsWith(prefix)) {
      throw new Error("Archivo de origen no válido");
    }
    let res = await fetch(
      cloudinary.url(ref.publicId, { resource_type: "raw", secure: true })
    );
    if (!res.ok) {
      // Cuentas con entrega restringida: descarga firmada
      res = await fetch(
        cloudinary.utils.private_download_url(ref.publicId, "", { resource_type: "raw" })
      );
    }
    if (!res.ok) throw new Error("No se pudo leer el archivo subido");
    inputs.push({
      name: String(ref.name || "documento.pdf"),
      buffer: Buffer.from(await res.arrayBuffer()),
      publicId: ref.publicId,
    });
  }
  const total = inputs.reduce((s, i) => s + i.buffer.length, 0);
  if (total > MAX_INPUT) throw new Error("Los archivos superan los 100 MB");
  return inputs;
}

async function uploadAsset(pdf, input, allowed) {
  const ext = extOf(input.name);
  const mimeType = EXT_MIME[ext];
  if (!mimeType || (allowed && !allowed.includes(ext))) {
    throw new Error(`Formato no admitido: .${ext || "?"}`);
  }
  return pdf.upload({ readStream: bufferToStream(input.buffer), mimeType });
}

async function run(pdf, job, resultType) {
  const pollingURL = await pdf.submit({ job });
  const response = await pdf.getJobResult({ pollingURL, resultType });
  return response.result;
}

async function download(pdf, asset, name) {
  const stream = await pdf.getContent({ asset });
  const buffer = await streamToBuffer(stream.readStream);
  const mime = stream.mimeType || asset.mimeType || "application/octet-stream";
  return { name: `${name}.${OUT_EXT[mime] ?? "bin"}`, mime, buffer };
}

async function runOp(op, params, inputs, pdf) {
  const first = inputs[0];
  if (!first) throw new Error("Sube al menos un archivo");
  const base = baseOf(first.name);
  const onlyPdf = ["pdf"];

  switch (op) {
    case "extract": {
      const asset = await uploadAsset(pdf, first, onlyPdf);
      const job = new ExtractPDFJob({
        inputAsset: asset,
        params: new ExtractPDFParams({
          elementsToExtract: [ExtractElementType.TEXT, ExtractElementType.TABLES],
        }),
      });
      const result = await run(pdf, job, ExtractPDFResult);
      let json = result.contentJSON;
      if (!json && result.content) {
        const stream = await pdf.getContent({ asset: result.content });
        json = JSON.parse((await streamToBuffer(stream.readStream)).toString("utf8"));
      }
      const markdown = extractToMarkdown(json);
      return {
        markdown,
        files: [
          { name: `${base}.md`, mime: "text/markdown", buffer: Buffer.from(markdown) },
          {
            name: `${base}.json`,
            mime: "application/json",
            buffer: Buffer.from(JSON.stringify(json, null, 2)),
          },
        ],
      };
    }
    case "ocr": {
      const asset = await uploadAsset(pdf, first, onlyPdf);
      const job = new OCRJob({
        inputAsset: asset,
        params: new OCRParams({
          ocrLocale:
            params.locale === "en" ? OCRSupportedLocale.EN_US : OCRSupportedLocale.ES_ES,
        }),
      });
      const result = await run(pdf, job, OCRResult);
      return { files: [await download(pdf, result.asset, `${base}-ocr`)] };
    }
    case "compress": {
      const asset = await uploadAsset(pdf, first, onlyPdf);
      const level =
        { low: CompressionLevel.LOW, high: CompressionLevel.HIGH }[params.level] ??
        CompressionLevel.MEDIUM;
      const job = new CompressPDFJob({
        inputAsset: asset,
        params: new CompressPDFParams({ compressionLevel: level }),
      });
      const result = await run(pdf, job, CompressPDFResult);
      const out = await download(pdf, result.asset, `${base}-comprimido`);
      return { files: [out], before: first.buffer.length, after: out.buffer.length };
    }
    case "merge": {
      if (inputs.length < 2) throw new Error("Sube al menos 2 PDF para unir");
      const assets = [];
      for (const input of inputs) assets.push(await uploadAsset(pdf, input, onlyPdf));
      const combine = new CombinePDFParams();
      assets.forEach((a) => combine.addAsset(a));
      const result = await run(pdf, new CombinePDFJob({ params: combine }), CombinePDFResult);
      return { files: [await download(pdf, result.asset, `${base}-unido`)] };
    }
    case "split": {
      const asset = await uploadAsset(pdf, first, onlyPdf);
      const splitParams =
        params.mode === "ranges"
          ? new SplitPDFParams({ pageRanges: parseRanges(params.ranges) })
          : new SplitPDFParams({
              pageCount: Math.max(1, Math.min(200, Number(params.pageCount) || 1)),
            });
      const result = await run(
        pdf,
        new SplitPDFJob({ inputAsset: asset, params: splitParams }),
        SplitPDFResult
      );
      const assets = result.assets ?? (result.asset ? [result.asset] : []);
      const files = [];
      for (let i = 0; i < assets.length; i++) {
        files.push(await download(pdf, assets[i], `${base}-parte-${i + 1}`));
      }
      return { files };
    }
    case "export": {
      const asset = await uploadAsset(pdf, first, onlyPdf);
      const targetFormat =
        {
          xlsx: ExportPDFTargetFormat.XLSX,
          pptx: ExportPDFTargetFormat.PPTX,
          rtf: ExportPDFTargetFormat.RTF,
        }[params.format] ?? ExportPDFTargetFormat.DOCX;
      const result = await run(
        pdf,
        new ExportPDFJob({ inputAsset: asset, params: new ExportPDFParams({ targetFormat }) }),
        ExportPDFResult
      );
      return { files: [await download(pdf, result.asset, base)] };
    }
    case "images": {
      const asset = await uploadAsset(pdf, first, onlyPdf);
      const result = await run(
        pdf,
        new ExportPDFToImagesJob({
          inputAsset: asset,
          params: new ExportPDFToImagesParams({
            outputType: ExportPDFToImagesOutputType.LIST_OF_PAGE_IMAGES,
            targetFormat:
              params.format === "png"
                ? ExportPDFToImagesTargetFormat.PNG
                : ExportPDFToImagesTargetFormat.JPEG,
          }),
        }),
        ExportPDFToImagesResult
      );
      const files = [];
      for (let i = 0; i < result.assets.length; i++) {
        files.push(await download(pdf, result.assets[i], `${base}-pagina-${i + 1}`));
      }
      return { files };
    }
    case "create": {
      const asset = await uploadAsset(pdf, first, [
        "doc", "docx", "ppt", "pptx", "xls", "xlsx", "rtf", "txt",
        "jpg", "jpeg", "png", "gif", "bmp", "tif", "tiff",
      ]);
      const result = await run(pdf, new CreatePDFJob({ inputAsset: asset }), CreatePDFResult);
      return { files: [await download(pdf, result.asset, base)] };
    }
    default:
      throw new Error("Operación desconocida");
  }
}

async function htmlToPdf(url, pdf) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("URL inválida");
  }
  if (!/^https?:$/.test(parsed.protocol)) throw new Error("Solo se permiten URLs http y https");
  const result = await run(pdf, new HTMLToPDFJob({ inputURL: parsed.href }), HTMLToPDFResult);
  const name = baseOf(parsed.hostname.replace(/^www\./, ""));
  return { files: [await download(pdf, result.asset, name)] };
}

// Devuelve cada archivo en base64 o, si es grande, como enlace temporal
async function packFiles(files, uid) {
  const total = files.reduce((s, f) => s + f.buffer.length, 0);
  if (total <= INLINE_LIMIT) {
    return files.map((f) => ({
      name: f.name,
      mime: f.mime,
      size: f.buffer.length,
      data: f.buffer.toString("base64"),
    }));
  }
  try {
    await cloudinary.api.delete_resources_by_prefix(`fasttools/${uid}/pdf/out`, {
      resource_type: "raw",
    });
  } catch {
    // No había resultados anteriores
  }
  const packed = [];
  for (const f of files) {
    const upload = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: `fasttools/${uid}/pdf`,
          public_id: `out-${crypto.randomUUID()}-${f.name}`,
          resource_type: "raw",
        },
        (err, res) => (err ? reject(err) : resolve(res))
      );
      stream.end(f.buffer);
    });
    packed.push({ name: f.name, mime: f.mime, size: f.buffer.length, url: upload.secure_url });
  }
  return packed;
}

function adobeMessage(err) {
  if (err instanceof ServiceUsageError) {
    return "Se agotó la cuota gratuita de Adobe PDF Services de este mes";
  }
  if (err instanceof ServiceApiError) {
    const code = err.statusCode ?? err._statusCode;
    const known = {
      PDF_ALREADY_COMPRESSED: "Este PDF ya está comprimido al máximo",
      BAD_PDF: "El archivo no es un PDF válido",
      BAD_PDF_DAMAGED_FILE: "El PDF está dañado",
      BAD_PDF_PROTECTED_FILE: "El PDF está protegido con contraseña",
      PROTECTED_PDF: "El PDF está protegido con contraseña",
      INVALID_PAGE_RANGES: "Los rangos de páginas no existen en este PDF",
      TOO_MANY_PAGES: "El PDF tiene demasiadas páginas para esta operación",
      FILE_SIZE_EXCEEDED: "El archivo es demasiado grande para Adobe",
      PDF_ALREADY_SEARCHABLE: "Este PDF ya tiene texto buscable (no necesita OCR)",
    }[err.errorCode ?? err._errorCode];
    if (known) return known;
    if (code === 400 || code === 415) return "Adobe no pudo procesar este archivo (¿está dañado o protegido con contraseña?)";
    if (code === 401 || code === 403) return "Las credenciales de Adobe no son válidas";
    if (code === 429) return "Demasiadas solicitudes a Adobe, espera un momento";
    return `Error del servicio de Adobe (${code ?? "desconocido"})`;
  }
  return err?.message || "Error al procesar el PDF";
}

export async function POST(req) {
  let inputs = [];
  try {
    const form = await req.formData();
    const uid = String(form.get("uid") || "");
    if (!uid) return fail("Falta el uid");
    const { error: authError } = await requireUser(req, uid);
    if (authError) return authError;

    const op = String(form.get("op") || "");
    const params = JSON.parse(form.get("params") || "{}");
    const pdf = createPDFServices();

    let output;
    if (op === "html") {
      output = await htmlToPdf(String(params.url || ""), pdf);
    } else {
      inputs = await readInputs(form, uid);
      output = await runOp(op, params, inputs, pdf);
    }

    const { files, ...rest } = output;
    return Response.json({ ...rest, files: await packFiles(files, uid) });
  } catch (err) {
    console.error("PDF:", err?.message || err);
    return fail(adobeMessage(err), 500);
  } finally {
    // Borrar los originales subidos a Cloudinary
    for (const input of inputs) {
      if (input.publicId) {
        cloudinary.uploader
          .destroy(input.publicId, { resource_type: "raw" })
          .catch(() => {});
      }
    }
  }
}
