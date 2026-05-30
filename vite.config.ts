import { defineConfig } from "vite";

export default defineConfig({
  // host:true permite abrir no celular pela rede local.
  // ATENÇÃO: getUserMedia (microfone) só funciona em contexto seguro:
  // localhost OU https. Em IP de rede (http://192.168.x.x) o navegador
  // bloqueia o mic. Para testar no celular, use `npm run dev -- --host`
  // junto de um túnel https (ex: ngrok) OU teste primeiro no desktop.
  server: { host: true },
});
