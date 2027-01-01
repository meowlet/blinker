import { existsSync, statSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const SRC = new URL("../src/", import.meta.url);
const ENDINGS = [".ts", ".tsx", "/index.ts"];

function fileAt(url) {
  const path = fileURLToPath(url);
  if (existsSync(path) && statSync(path).isFile()) return url;
  const ending = ENDINGS.find((end) => existsSync(path + end));
  return ending ? pathToFileURL(path + ending).href : null;
}

function localUrl(specifier, parentURL) {
  if (specifier.startsWith("@/")) return new URL(specifier.slice(2), SRC).href;
  const relative = specifier.startsWith("./") || specifier.startsWith("../");
  if (!relative || !parentURL?.startsWith(SRC.href)) return null;
  return new URL(specifier, parentURL).href;
}

function resolve(specifier, context, next) {
  const local = localUrl(specifier, context.parentURL);
  const url = local ? fileAt(local) : null;
  if (url?.endsWith(".json"))
    return {
      url,
      format: "json",
      importAttributes: { type: "json" },
      shortCircuit: true,
    };
  const found = next(url ?? specifier, context);
  const ours = found.url.startsWith(SRC.href) && /\.ts(\?|$)/.test(found.url);
  return ours ? { ...found, format: "module-typescript" } : found;
}

registerHooks({ resolve });
