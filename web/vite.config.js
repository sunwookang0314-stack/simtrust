import { existsSync, readdirSync, rmSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// 실제 서비스 캡처(public/captures/)는 비공개라 (TRD SEC-12) 빌드 결과(dist/)에 넣지 않는다.
// 12/7 예외: 직접 해 보기 예시 4장(linkareer/web/F1~F4.png)만 남긴다. 그 밖의 캡처는 개발 서버(npm run dev)에서만 보인다
const KEEP = new Set(["F1.png", "F2.png", "F3.png", "F4.png"].map(f => `linkareer/web/${f}`));
const dropCaptures = {
  name: "drop-private-captures",
  apply: "build",
  closeBundle() {
    const root = resolve(__dirname, "dist/captures");
    if (!existsSync(root)) return;
    const walk = dir => readdirSync(dir, { withFileTypes: true }).forEach(e => {
      const p = join(dir, e.name);
      if (e.isDirectory()) { walk(p); if (!readdirSync(p).length) rmSync(p, { recursive: true }); }
      else if (!KEEP.has(relative(root, p).split(sep).join("/"))) rmSync(p);
    });
    walk(root);
  },
};

// base "./": GitHub Pages 하위 경로(/simtrust/web/)에서도 파일을 찾게 상대 경로로 빌드한다
export default defineConfig({
  plugins: [react(), dropCaptures],
  base: "./",
});
