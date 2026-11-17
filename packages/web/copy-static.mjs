// Copies the non-TS assets next to the compiled modules.
import { copyFileSync, mkdirSync } from "node:fs";

mkdirSync("dist", { recursive: true });
for (const f of ["index.html", "workbench.html", "quick-re.html", "styles.css"]) copyFileSync(`src/${f}`, `dist/${f}`);
