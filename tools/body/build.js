// Writes src/assets/body.bin from src/lib/bodyShape.js. Run after changing either:  npm run body
import { writeFileSync } from "node:fs";
import { REGIONS } from "../../src/data/bodyRegions.js";
import { pack } from "../../src/lib/bodyFile.js";
import { bodyMesh } from "../../src/lib/bodyShape.js";

const out = new URL("../../src/assets/body.bin", import.meta.url);
const bytes = pack(bodyMesh(), Object.keys(REGIONS));
writeFileSync(out, new Uint8Array(bytes));
console.log(`body.bin: ${Math.round(bytes.byteLength / 1024)} KB`);
