// Configuração do laboratório do chat com Redis real. Sem webServer, sem
// baseURL e sem retry: o workflow sobe tudo antes, e um cenário que só passa na
// segunda tentativa não serve de evidência.
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: "cenarios-chat-redis.spec.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: true,
  // O R8 espera o runner parar e retomar o Redis e o backplane reassinar.
  timeout: 300_000,
  expect: { timeout: 15_000 },
  use: { ...devices["Desktop Chrome"], trace: "off", screenshot: "off", video: "off" },
});
