import { defineConfig } from "vitest/config"
import react from "@vitejs/plugin-react"
import { writeFileSync } from "node:fs"
import path from "path"
import { uiStrings } from "./scripts/ui-strings.ts"

export default defineConfig({
  plugins: [
    react(),
    // Keeps the server's list of the app's own text in step with what is deployed.
    { name: "ui-strings", apply: "build", buildStart: () => writeFileSync(path.resolve(import.meta.dirname, "shared/ui-strings.json"), `${JSON.stringify(uiStrings(import.meta.dirname), null, 2)}\n`) },
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
    },
  },
  root: path.resolve(import.meta.dirname, "client"),
  envDir: import.meta.dirname,
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
  },
  test: { root: import.meta.dirname, include: ["**/*.test.ts"], exclude: ["node_modules/**"] },
})
