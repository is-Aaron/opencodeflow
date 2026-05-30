/// <reference types="vite/client" />

// Vite 在构建时将 process.env.NODE_ENV 内联替换
declare const process: { env: { NODE_ENV: string } };

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string;
  // 更多环境变量...
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
