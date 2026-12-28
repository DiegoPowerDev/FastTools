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
import { useState } from "react";
import toast from "react-hot-toast";
import * as jose from "jose";
import styles from "../style.module.css";
import { Input } from "../ui/input";
import { cn } from "@/lib/utils";

export default function JWTGenerator({ theme, textTheme }) {
  const [rsa, setRsa] = useState(false);
  const [payload, setPayload] = useState("");
  const [secret, setSecret] = useState("");
  const [algorithm, setAlgorithm] = useState("HS256");
  const [token, setToken] = useState("");
  const [expiration, setExpiration] = useState(false);
  const [expiryMinutes, setExpiryMinutes] = useState(60);

  const [publicKey, setPublicKey] = useState("");
  const [privateKey, setPrivateKey] = useState("");

  const formatJSON = () => {
    try {
      const formatted = JSON.stringify(JSON.parse(payload), null, 2);
      setPayload(formatted);
      toast.success("¡Payload formateado!");
    } catch {
      toast.error("JSON inválido en el payload");
    }
  };

  // ✅ corregido y funcionando en componentes separados
  const generateRSAKeys = async () => {
    try {
      // ✅ Generar clave RSA extractable
      const keyPair = await window.crypto.subtle.generateKey(
        {
          name: "RSASSA-PKCS1-v1_5",
          modulusLength: 2048,
          publicExponent: new Uint8Array([1, 0, 1]),
          hash: "SHA-256",
        },
        true, // ⬅️ permite exportarlas
        ["sign", "verify"]
      );

      // ✅ Exportar claves
      const publicKeyBuffer = await window.crypto.subtle.exportKey(
        "spki",
        keyPair.publicKey
      );
      const privateKeyBuffer = await window.crypto.subtle.exportKey(
        "pkcs8",
        keyPair.privateKey
      );

      // ✅ Convertir a PEM
      const toPEM = (buffer, label) => {
        const base64 = window.btoa(
          String.fromCharCode(...new Uint8Array(buffer))
        );
        const formatted = base64.match(/.{1,64}/g).join("\n");
        return `-----BEGIN ${label}-----\n${formatted}\n-----END ${label}-----`;
      };

      const publicPem = toPEM(publicKeyBuffer, "PUBLIC KEY");
      const privatePem = toPEM(privateKeyBuffer, "PRIVATE KEY");

      setPublicKey(publicPem);
      setPrivateKey(privatePem);

      toast.success("¡Claves RSA generadas!");
    } catch (err) {
      console.error("Falló la generación RSA:", err);
      toast.error("No se pudieron generar las claves RSA");
    }
  };
  const handleGenerate = async () => {
    let payloadObj;
    try {
      payloadObj = JSON.parse(payload || "{}");
      if (typeof payloadObj !== "object" || Array.isArray(payloadObj) || payloadObj === null)
        return toast.error("El payload debe ser un objeto JSON");
    } catch (e) {
      return toast.error(`JSON inválido en el payload: ${e.message}`);
    }
    try {
      const now = Math.floor(Date.now() / 1000);
      const exp = now + expiryMinutes * 60;

      let signedJwt;
      let jwtBuilder = new jose.SignJWT(payloadObj).setProtectedHeader({
        alg: algorithm,
        typ: "JWT",
      });

      // ✅ Solo agregar expiración si el checkbox está activo
      if (expiration) {
        jwtBuilder = jwtBuilder.setExpirationTime(exp).setIssuedAt(now);
      }

      if (algorithm.startsWith("HS")) {
        if (!secret) return toast.error("Falta la clave secreta");
        const key = new TextEncoder().encode(secret);
        signedJwt = await jwtBuilder.sign(key);
      } else if (algorithm === "RS256") {
        if (!privateKey) return toast.error("Falta la clave privada");
        const pk = await jose.importPKCS8(privateKey, "RS256");
        signedJwt = await jwtBuilder.sign(pk);
      } else {
        return toast.error("Algoritmo no soportado");
      }

      setToken(signedJwt);
      toast.success("¡JWT generado!");
    } catch (err) {
      console.error(err);
      toast.error(algorithm === "RS256" ? "Clave privada inválida (se espera PEM PKCS#8)" : `No se pudo generar el JWT: ${err.message}`);
    }
  };

  const handleCopy = async () => {
    if (!token) return;
    await navigator.clipboard.writeText(token);
    toast.success("¡Token copiado!");
  };
  const handleCopyPublic = async () => {
    if (!publicKey) return;
    await navigator.clipboard.writeText(publicKey);
    toast.success("¡Clave pública copiada!");
  };
  const handlePrivate = async () => {
    if (!privateKey) return;
    await navigator.clipboard.writeText(privateKey);
    toast.success("¡Clave privada copiada!");
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-between">
        <label className="font-bold text-sm">Payload (JSON)</label>
        <button
          onClick={formatJSON}
          style={{
            color: theme,
            backgroundColor: textTheme,
            outline: `1px solid ${textTheme}50`,
          }}
          className="px-2 h-6 text-xs rounded hover:opacity-80 font-bold "
        >
          FORMATEAR
        </button>
      </div>
      <div className="">
        <textarea
          style={{
            color: "var(--ft-ink)",
            outline: `1px solid ${textTheme}50`,
            "--theme": textTheme,
            backgroundColor: theme,
          }}
          rows={3}
          value={payload}
          onChange={(e) => setPayload(e.target.value)}
          className={`p-2 rounded bg-transparent font-mono text-sm w-full resize-none ${styles.scrollContainer}`}
          placeholder='{"name": "Diego", "age": 32}'
        />
        <div className="flex gap-2 justify-between items-center">
          <div className="flex gap-2 items-center justify-center">
            <label className="font-bold text-sm md:text-sm">Algoritmo:</label>

            <Select
              style={{ color: textTheme }}
              value={algorithm}
              onValueChange={setAlgorithm}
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
          <div className="flex gap-2">
            <span className="font-bold ">¿Expiración?:</span>
            <input
              onChange={(e) => setExpiration(e.target.checked)}
              type="checkbox"
            />
          </div>
          <div className="flex gap-2 items-center justify-center">
            <label className="text-sm md:text-sm font-bold ">
              Expira en (minutos)
            </label>
            <Input
              type="number"
              min={0}
              style={{
                color: textTheme,
                border: `1px solid ${textTheme}90`,
                backgroundColor: theme,
              }}
              disabled={!expiration}
              value={expiryMinutes}
              onChange={(e) => setExpiryMinutes(e.target.value)}
              className="disabled:opacity-40 p-1 w-12 rounded bg-transparent text-sm"
            />
            <span className="text-xs text-gray-400">({expiryMinutes} min)</span>
          </div>
        </div>
      </div>

      {algorithm.startsWith("HS") ? (
        <div>
          <div className="flex items-center justify-between">
            <label className="text-sm font-bold ">Clave secreta (HMAC)</label>
            <button
              type="button"
              onClick={() => {
                // 256 bits aleatorios en base64url (suficiente para HS256/384/512)
                const bytes = crypto.getRandomValues(new Uint8Array(32));
                setSecret(btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""));
                toast.success("Clave aleatoria de 256 bits generada");
              }}
              style={{ color: theme, backgroundColor: textTheme }}
              className="rounded-[3px] px-2 py-0.5 font-mono text-[10px] font-bold hover:opacity-80"
            >
              GENERAR
            </button>
          </div>
          <input
            type="text"
            value={secret}
            style={{
              color: textTheme,
              outline: `1px solid ${textTheme}50`,
              "--theme": textTheme,
              backgroundColor: theme,
            }}
            onChange={(e) => setSecret(e.target.value)}
            className="p-2 rounded bg-transparent w-full"
            placeholder="Clave para algoritmos HS"
          />
        </div>
      ) : (
        <>
          <div className="flex gap-2">
            <button
              onClick={() => {
                setRsa(true);
              }}
              style={{
                color: theme,
                backgroundColor: textTheme,
              }}
              className="p-2 h-10 rounded font-semibold hover:opacity-80"
            >
              GENERAR CLAVES RSA
            </button>
          </div>
        </>
      )}

      <button
        onClick={handleGenerate}
        style={{
          color: theme,
          backgroundColor: textTheme,
          outline: `1px solid ${textTheme}50`,
        }}
        className="ft-grad rounded p-2 h-10 font-bold hover:opacity-90"
      >
        GENERAR TOKEN
      </button>

      <div className="">
        <span className="text-sm font-bold ">JWT generado</span>

        <div className="flex gap-2 w-full ">
          <pre
            style={{
              "--theme": textTheme,
              outline: `1px solid ${textTheme}50`,
              color: "var(--ft-ink)",
              backgroundColor: theme,
            }}
            className={`font-bold p-2 w-full h-10 items-center rounded overflow-auto text-xs break-all ${styles.scrollContainer}`}
          >
            {token && <span>{token}</span>}
          </pre>

          <button
            onClick={handleCopy}
            style={{
              color: theme,
              backgroundColor: textTheme,
              outline: `1px solid ${textTheme}50`,
            }}
            className="p-2 h-10 text-xs rounded hover:opacity-80 font-bold "
          >
            COPIAR
          </button>
        </div>
      </div>
      <Dialog open={rsa} onOpenChange={setRsa}>
        <DialogContent
          style={{
            color: textTheme,
            backgroundColor: theme,
            border: `1px solid ${textTheme}`,
          }}
          className=" md:w-[60vw] 2xl:h-[70vh] h-[85vh]  overflow-hidden"
        >
          <DialogHeader>
            <DialogTitle className="text-center" style={{ color: textTheme }}>
              CLAVES RSA
            </DialogTitle>
            <div className="py-3 w-full flex justify-center items-center gap-4">
              <button
                onClick={generateRSAKeys}
                style={{ color: theme, backgroundColor: textTheme }}
                className="ft-grad p-2 rounded h-10 font-semibold hover:opacity-80"
              >
                GENERAR CLAVES RSA
              </button>
              <button
                style={{ color: theme, backgroundColor: textTheme }}
                onClick={() => {
                  setPublicKey("");
                  setPrivateKey("");
                  toast.success("Claves borradas");
                }}
                className="p-2 h-10 rounded font-bold"
              >
                BORRAR CLAVES
              </button>
            </div>
            <div className="w-full     flex gap-2">
              <div className="w-full h-full flex flex-col gap-4">
                <textarea
                  style={{
                    "--theme": textTheme,
                    outline: `1px solid ${textTheme}`,
                    color: "var(--ft-ink)",
                    backgroundColor: theme,
                  }}
                  value={publicKey}
                  placeholder="Clave pública (SPKI)"
                  onChange={(e) => setPublicKey(e.target.value)}
                  className={cn(
                    "p-2 rounded bg-black w-full font-mono text-xs resize-none 2xl:h-96 h-72",
                    styles.scrollContainer
                  )}
                />
                <div className="w-full flex items-center justify-center">
                  <button
                    onClick={handleCopyPublic}
                    style={{ color: theme, backgroundColor: textTheme }}
                    className="p-2 h-10 font-bold w-3/4 rounded hover:opacity-80"
                  >
                    COPIAR
                  </button>
                </div>
              </div>
              <div className="w-full h-full flex flex-col gap-4">
                <textarea
                  style={{
                    "--theme": textTheme,
                    outline: `1px solid ${textTheme}`,
                    color: "var(--ft-ink)",
                    backgroundColor: theme,
                  }}
                  placeholder="Clave privada (PKCS8)"
                  value={privateKey}
                  onChange={(e) => setPrivateKey(e.target.value)}
                  className={cn(
                    "p-2 rounded bg-black w-full font-mono text-xs resize-none 2xl:h-96 h-72",
                    styles.scrollContainer
                  )}
                />
                <div className="w-full flex items-center justify-center">
                  <button
                    onClick={handlePrivate}
                    style={{ color: theme, backgroundColor: textTheme }}
                    className="p-2 h-10 w-3/4 font-bold  rounded hover:opacity-80"
                  >
                    COPIAR
                  </button>
                </div>
              </div>
            </div>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    </div>
  );
}
