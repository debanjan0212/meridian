import { getStore } from "@netlify/blobs"
import { handle, hashKey, isUiString, json, rateLimited, readBody, userFrom } from "../../shared/server"
import { completeJson, resolveConfigs } from "../../shared/llm"

const SYSTEM = `You translate the interface of Meridian, a travel planning website.
Keep the brand name Meridian, place names people search for, numbers, currency symbols, emoji and punctuation as they are.
Keep each string short and natural for a website button, label or sentence.`

const languageName = (lang: string) => new Intl.DisplayNames(["en"], { type: "language", fallback: "none" }).of(lang)

/** One model call. Null unless the answer lines up one-to-one with what was sent. */
async function translate(language: string, texts: string[]): Promise<string[] | null> {
  const configs = resolveConfigs(process.env)
  if (!texts.length || !configs.length) return null
  const result = await completeJson<unknown>({
    configs, system: SYSTEM, maxTokens: 6000,
    prompt: `Translate each string in this JSON array from English into ${language}. Return a JSON array of the same length, in the same order.\n${JSON.stringify(texts)}`,
  })
  if (!Array.isArray(result) || result.length !== texts.length) return null
  return texts.map((t, i) => (typeof result[i] === "string" && result[i] ? String(result[i]).slice(0, 1000) : t))
}

/**
 * Translates page text into any language. The app's own strings (shared/ui-strings.json) are translated once per
 * language and cached for every visitor. Other text, such as a trip plan, is translated only for a signed-in user,
 * in its own model call, and never cached on the server.
 */
export default handle(async (req, ctx) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405)
  if (rateLimited(`tr:${ctx.ip || "unknown"}`, 30)) return json({ error: "Slow down." }, 429)
  const b = await readBody<{ lang?: string; texts?: unknown }>(req)
  const lang = String(b?.lang || "")
  const language = /^[a-z]{2,3}$/.test(lang) && lang !== "en" ? languageName(lang) : undefined
  if (!language) return json({ error: "Bad language." }, 400)
  const texts = Array.isArray(b?.texts) ? [...new Set(b!.texts.filter((t): t is string => typeof t === "string" && t.length > 0 && t.length <= 500))].slice(0, 100) : []
  if (!texts.length) return json({ translations: {} })

  // Fresh store name: entries written before the allow-list existed are never served.
  let store: ReturnType<typeof getStore> | null = null
  try { store = getStore("ui-translations") } catch { store = null }
  const key = (t: string) => `${lang}:${hashKey(t)}`
  const own = texts.filter(isUiString)
  const known = await Promise.all(own.map((t) => store?.get(key(t), { type: "text" }).catch(() => null) ?? null))
  const out: Record<string, string> = {}
  const missing: string[] = []
  own.forEach((t, i) => (known[i] ? (out[t] = known[i] as string) : missing.push(t)))

  // This batch holds only the app's own strings, so only they shape what is stored for everyone.
  const fresh = await translate(language, missing)
  if (fresh) {
    await Promise.all(missing.map(async (t, i) => {
      out[t] = fresh[i]
      try { await store?.set(key(t), fresh[i]) } catch { /* cache is best-effort */ }
    }))
  }

  const other = texts.filter((t) => !isUiString(t))
  if (other.length) {
    const user = await userFrom(req)
    if (user && !rateLimited(`tr-user:${user.id}`, 30)) (await translate(language, other))?.forEach((tr, i) => (out[other[i]] = tr))
  }
  return json({ translations: out })
})
