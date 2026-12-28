"use client";
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import * as jose from "jose";
import styles from "../style.module.css";
import { DialogClose } from "@radix-ui/react-dialog";

// "hace 5 min" / "en 2 h" sin dependencias
function relative(seconds) {
  const diff = seconds * 1000 - Date.now();
  const abs = Math.abs(diff);
  const units = [
    ["year", 31536000000],
    ["month", 2592000000],
    ["day", 86400000],
    ["hour", 3600000],
    ["minute", 60000],
    ["second", 1000],
  ];
  const [unit, ms] = units.find(([, ms]) => abs >= ms) ?? units[3];
  return new Intl.RelativeTimeFormat("es", { numeric: "auto" }).format(Math.round(diff / ms), unit);
}

const TIME_CLAIMS = [
  ["iat", "Emitido"],
  ["nbf", "Válido desde"],
  ["exp", "Expira"],
];

function decode(token) {
  const t = token.trim();
  if (!t) return { header: null, payload: null, error: null };
  try {
    if (t.split(".").length !== 3) throw new Error("Un JWT tiene 3 partes separadas por puntos");
    return { header: jose.decodeProtectedHeader(t), payload: jose.decodeJwt(t), error: null };
  } catch (err) {
    return { header: null, payload: null, error: err.message || "Token inválido" };
  }
}

export default function JWTVerifier({ theme, textTheme }) {
  const [verifyToken, setVerifyToken] = useState("");
  const [verifySecret, setVerifySecret] = useState("");
  const [verifyPublicKey, setVerifyPublicKey] = useState("");
  const [verifyAlgorithm, setVerifyAlgorithm] = useState("HS256");
  // null = sin comprobar, true = firma válida, false = firma inválida
  const [signature, setSignature] = useState(null);

  // Decodificación en vivo: no hace falta pulsar nada para ver el contenido
  const { header: headerResult, payload: payloadResult, error: decodeError } = useMemo(
    () => decode(verifyToken),
    [verifyToken]
  );

  // El algoritmo del selector sigue al del token
  useEffect(() => {
    if (headerResult?.alg && ["HS256", "HS384", "HS512", "RS256"].includes(headerResult.alg)) {
      setVerifyAlgorithm(headerResult.alg);
    }
  }, [headerResult?.alg]);

  useEffect(() => setSignature(null), [verifyToken, verifySecret, verifyPublicKey]);

  const now = Math.floor(Date.now() / 1000);
  const exp = payloadResult?.exp;
  const nbf = payloadResult?.nbf;
  const timeStatus = !payloadResult
    ? null
    : typeof exp === "number" && exp < now
      ? { label: `Expiró ${relative(exp)}`, color: "#f87171" }
      : typeof nbf === "number" && nbf > now
        ? { label: `No es válido hasta ${relative(nbf)}`, color: "#facc15" }
        : typeof exp === "number"
          ? { label: `Válido · expira ${relative(exp)}`, color: "#4ade80" }
          : { label: "Sin expiración", color: "#94a3b8" };

  const handleVerify = async () => {
    if (!verifyToken.trim()) return toast.error("Pega un token para verificarlo");
    if (decodeError) return toast.error(decodeError);
    const alg = headerResult?.alg;
    try {
      if (alg?.startsWith("HS")) {
        if (!verifySecret) return toast.error("Escribe la clave secreta");
        await jose.jwtVerify(verifyToken.trim(), new TextEncoder().encode(verifySecret), {
          algorithms: [alg],
          clockTolerance: Infinity, // aquí se comprueba la firma; la expiración se muestra aparte
        });
      } else if (alg && /^(RS|PS|ES)\d+$/.test(alg)) {
        if (!verifyPublicKey.trim()) return toast.error("Agrega la clave pública");
        const pubKey = await jose.importSPKI(verifyPublicKey.trim(), alg);
        await jose.jwtVerify(verifyToken.trim(), pubKey, { algorithms: [alg], clockTolerance: Infinity });
      } else {
        return toast.error(`Algoritmo no soportado: ${alg ?? "ninguno"}`);
      }
      setSignature(true);
      toast.success("Firma verificada");
    } catch (err) {
      console.error(err);
      setSignature(false);
      toast.error("Firma inválida");
    }
  };
  return (
    <>
      <div className="flex flex-col gap-2">
        <div className="flex gap-4 items-center">
          <label className="text-sm font-bold ">TOKEN</label>
          <input
            type="text"
            style={{
              color: textTheme,
              outline: `1px solid ${textTheme}50`,
              backgroundColor: theme,
            }}
            value={verifyToken}
            onChange={(e) => setVerifyToken(e.target.value)}
            className="p-2 rounded bg-transparent font-mono text-sm w-full"
            placeholder="Pega aquí un token JWT..."
          />
        </div>
        <button
          onClick={handleVerify}
          style={{ color: theme, backgroundColor: textTheme }}
          className="ft-grad rounded p-2 font-bold w-full h-10 mt-2 hover:opacity-90"
        >
          VERIFICAR FIRMA
        </button>
        <div className="w-full h-full flex gap-2 items-center">
          <div className="w-1/4">
            <label className="text-sm font-bold ">Algoritmo</label>
            <Select
              style={{ color: textTheme }}
              value={verifyAlgorithm}
              onValueChange={setVerifyAlgorithm}
              className="p-2 rounded w-full bg-transparent"
            >
              <SelectTrigger
                style={{
                  color: textTheme,
                  border: `1px solid ${textTheme}50`,
                  backgroundColor: theme,
                }}
                className=" w-[100px] md:w-[150px]"
              >
                <SelectValue placeholder="Formato" />
              </SelectTrigger>
              <SelectContent
                style={{
                  color: textTheme,
                  border: `1px solid ${textTheme}50`,
                  backgroundColor: theme,
                }}
              >
                <SelectItem value="HS256">HS256 (SHA-256)</SelectItem>
                <SelectItem value="HS384">HS384 (SHA-384)</SelectItem>
                <SelectItem value="HS512">HS512 (SHA-512)</SelectItem>
                <SelectItem value="RS256">RS256 (RSA)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="w-full">
            {!(headerResult?.alg ? !headerResult.alg.startsWith("HS") : verifyAlgorithm === "RS256") ? (
              <>
                <label className="text-sm font-bold ">Clave secreta</label>
                <input
                  type="text"
                  style={{
                    color: textTheme,
                    outline: `1px solid ${textTheme}50`,
                    backgroundColor: theme,
                  }}
                  value={verifySecret}
                  onChange={(e) => setVerifySecret(e.target.value)}
                  className="p-2 rounded bg-transparent w-full"
                  placeholder="Clave secreta"
                />
              </>
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <Dialog>
                  <DialogTrigger
                    style={{
                      color: theme,
                      backgroundColor: textTheme,
                    }}
                    className="p-2 rounded w-3/4 md:w-1/4 font-semibold hover:opacity-80"
                  >
                    CLAVE PÚBLICA
                  </DialogTrigger>
                  <DialogContent
                    style={{
                      color: textTheme,
                      backgroundColor: theme,
                      border: `1px solid ${textTheme}`,
                    }}
                    className="flex flex-col  justify-center gap-2 w-full md:w-80 h-[80vh] 2xl:h-[60vh] 2xl:w-[90vw] bg-black border-white border-2 text-ft-ink overflow-hidden"
                  >
                    <DialogHeader></DialogHeader>
                    <DialogTitle
                      className="text-center"
                      style={{ color: textTheme }}
                    >
                      CLAVE PÚBLICA
                    </DialogTitle>
                    <div
                      style={{ color: textTheme }}
                      className="flex flex-col gap-4"
                    >
                      <textarea
                        style={{
                          outline: `1px solid ${textTheme}`,
                          backgroundColor: theme,
                        }}
                        placeholder={`-----BEGIN PUBLIC KEY-----\n\n\n\n........\n\n\n\n\n\n\n-----END PUBLIC KEY-----`}
                        value={verifyPublicKey}
                        onChange={(e) => setVerifyPublicKey(e.target.value)}
                        className=" p-2 rounded bg-black font-mono text-xs w-full h-80 resize-none"
                      />
                      <DialogClose
                        style={{ color: theme, backgroundColor: textTheme }}
                        className="flex h-10 w-full font-bold items-center justify-center hover:opacity-80 duration-300 p-2 rounded"
                      >
                        CERRAR
                      </DialogClose>
                    </div>
                  </DialogContent>
                </Dialog>
              </div>
            )}{" "}
          </div>
        </div>
      </div>

      {/* Estado: formato, tiempo y firma */}
      <div className="mt-3 flex flex-wrap items-center gap-2 font-mono text-[11px]">
        {decodeError ? (
          <span className="rounded-[3px] border border-ft-danger/60 bg-ft-danger/10 px-2 py-1 text-ft-danger">
            ⚠ {decodeError}
          </span>
        ) : headerResult ? (
          <>
            <span className="rounded-[3px] border border-white/15 bg-black/40 px-2 py-1">
              alg <b>{headerResult.alg}</b>
            </span>
            {timeStatus && (
              <span
                className="rounded-[3px] px-2 py-1 font-bold text-black"
                style={{ backgroundColor: timeStatus.color }}
              >
                {timeStatus.label}
              </span>
            )}
            {signature !== null && (
              <span
                className="rounded-[3px] px-2 py-1 font-bold text-black"
                style={{ backgroundColor: signature ? "#4ade80" : "#f87171" }}
              >
                {signature ? "✓ Firma verificada" : "✗ Firma inválida"}
              </span>
            )}
          </>
        ) : (
          <span className="text-ft-ink/40">Pega un token: se decodifica en tu navegador, no se envía nada.</span>
        )}
      </div>

      {payloadResult && TIME_CLAIMS.some(([k]) => typeof payloadResult[k] === "number") && (
        <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-1 font-mono text-[11px]">
          {TIME_CLAIMS.filter(([k]) => typeof payloadResult[k] === "number").map(([k, label]) => (
            <div key={k} className="rounded-[3px] bg-black/40 px-2 py-1">
              <div className="text-ft-ink/40">
                {label} <span className="opacity-60">({k})</span>
              </div>
              <div>{new Date(payloadResult[k] * 1000).toLocaleString("es")}</div>
              <div className="text-ft-ink/50">{relative(payloadResult[k])}</div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-2 grid grid-cols-1 sm:grid-cols-[2fr_3fr] gap-2 w-full">
        <div>
          <label className="text-sm font-bold">Cabecera</label>
          <pre
            style={{
              "--theme": textTheme,
              border: `1px solid ${textTheme}50`,
              color: "var(--ft-ink)",
              background: theme,
            }}
            className={`p-2 rounded overflow-auto text-xs md:text-sm whitespace-pre-wrap break-all h-40 ${styles.scrollContainer}`}
          >
            {headerResult && JSON.stringify(headerResult, null, 2)}
          </pre>
        </div>
        <div>
          <label className="text-sm font-bold">Payload</label>
          <pre
            style={{
              "--theme": textTheme,
              border: `1px solid ${textTheme}50`,
              color: "var(--ft-ink)",
              background: theme,
            }}
            className={`p-2 rounded overflow-auto text-xs md:text-sm whitespace-pre-wrap break-all h-40 ${styles.scrollContainer}`}
          >
            {payloadResult && JSON.stringify(payloadResult, null, 2)}
          </pre>
        </div>
      </div>
    </>
  );
}
