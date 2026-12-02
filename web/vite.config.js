import { rmSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// 실제 서비스 캡처(public/captures/)는 비공개라 (TRD SEC-12) 빌드 결과(dist/)에 넣지 않는다.
// 발표 때는 개발 서버(npm run dev)로 띄우면 캡처가 보이고, 배포용 빌드에는 자동으로 빠진다
const dropCaptures = {
  name: "drop-private-captures",
  apply: "build",
  closeBundle() { rmSync(resolve(__dirname, "dist/captures"), { recursive: true, force: true }); },
};

// base "./": GitHub Pages 하위 경로(/simtrust/web/)에서도 파일을 찾게 상대 경로로 빌드한다
export default defineConfig({
  plugins: [react(), dropCaptures],
  base: "./",
});
