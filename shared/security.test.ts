import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import type { User } from "@supabase/supabase-js"
import UI_STRINGS from "./ui-strings.json"
import { uiStrings } from "../scripts/ui-strings"

// In-memory stand-ins for Netlify Blobs, the model and Supabase.
const stores = vi.hoisted(() => new Map<string, Map<string, unknown>>())
vi.mock("@netlify/blobs", () => ({
  getStore: (name: string) => {
    const m = stores.get(name) ?? stores.set(name, new Map()).get(name)!
    return { get: async (k: string) => m.get(k) ?? null, set: async (k: string, v: unknown) => void m.set(k, v), setJSON: async (k: string, v: unknown) => void m.set(k, v) }
  },
}))

const prompts = vi.hoisted(() => [] as string[][])
vi.mock("./llm", () => ({
  resolveConfigs: () => [{ provider: "gemini", apiKey: "k", model: "m" }],
  completeJson: async ({ prompt }: { prompt: string }) => {
    const sent = JSON.parse(prompt.slice(prompt.indexOf("\n") + 1)) as string[]
    prompts.push(sent)
    return sent.map((t) => `fr:${t}`)
  },
}))

type Row = Record<string, unknown>
const passes = vi.hoisted(() => [] as Record<string, unknown>[])
vi.mock("@supabase/supabase-js", () => {
  const query = (rows: Row[]): unknown => ({
    select: () => query(rows),
    eq: (k: string, v: unknown) => query(rows.filter((r) => r[k] === v)),
    order: () => query(rows),
    limit: async (n: number) => ({ data: rows.slice(0, n), error: null }),
  })
  return {
    createClient: () => ({
      auth: { getUser: async (t: string) => (t === "good" ? { data: { user: { id: "u1", email: "a@b.c" } }, error: null } : { data: { user: null }, error: new Error("bad token") }) },
      from: () => query(passes),
    }),
  }
})

const { handle, whoAmI } = await import("./server")
const translate = (await import("../netlify/functions/translate.mts")).default
const photo = (await import("../netlify/functions/photo.mts")).default

const OWN = "Please sign in first."
const OTHER = "Some text the app never ships"
let ip = 0
const post = (body: unknown, token?: string) =>
  translate(new Request("http://x/api/translate", { method: "POST", body: JSON.stringify(body), headers: token ? { authorization: `Bearer ${token}` } : {} }), { ip: `10.0.0.${++ip}` })

beforeAll(() => {
  process.env.VITE_SUPABASE_URL = "http://supabase.test"
  process.env.SUPABASE_SECRET_KEY = "secret"
})
afterEach(() => {
  stores.clear()
  prompts.length = 0
  passes.length = 0
  delete process.env.PAYMENTS_MODE
})

describe("translation allow-list", () => {
  it("lists the app's own text, exactly as the source has it today", () => {
    // If this fails, run `npm run build`: it rewrites shared/ui-strings.json from the source.
    expect(UI_STRINGS).toEqual(uiStrings(process.cwd()))
    expect(UI_STRINGS).toContain(OWN)
    expect(UI_STRINGS).toContain("Terms & privacy") // JSX entities decoded, as React renders them
  })

  it("translates and caches only the app's own strings for signed-out visitors", async () => {
    const res = await (await post({ lang: "fr", texts: [OWN, OTHER] })).json()
    expect(res.translations).toEqual({ [OWN]: `fr:${OWN}` })
    expect(prompts).toEqual([[OWN]])
    expect([...stores.get("ui-translations")!.values()]).toEqual([`fr:${OWN}`])
  })

  it("translates other text for a signed-in user in its own call, and never caches it", async () => {
    const res = await (await post({ lang: "fr", texts: [OWN, OTHER] }, "good")).json()
    expect(res.translations).toEqual({ [OWN]: `fr:${OWN}`, [OTHER]: `fr:${OTHER}` })
    expect(prompts).toEqual([[OWN], [OTHER]])
    expect([...stores.get("ui-translations")!.values()]).toEqual([`fr:${OWN}`])
  })

  it("refuses languages that do not exist", async () => {
    expect((await post({ lang: "xx", texts: [OWN] })).status).toBe(400)
    expect(prompts).toEqual([])
  })
})

describe("photos", () => {
  const get = (q: string, token?: string) =>
    photo(new Request(`http://x/api/photo?q=${encodeURIComponent(q)}`, { headers: token ? { authorization: `Bearer ${token}` } : {} }), { ip: `10.1.0.${++ip}` })
  it("serves the app's own picks signed out, and needs a sign-in for any other search", async () => {
    expect((await get("lapland northern lights")).status).toBe(404) // allowed; no Unsplash key in tests
    expect((await get("anything else")).status).toBe(401)
    expect((await get("anything else", "good")).status).toBe(404)
  })
})

describe("passes", () => {
  const user = { id: "u1", email: "a@b.c" } as User
  it("only honours passes bought in the current payments mode", async () => {
    passes.push({ user_id: "u1", mode: "sandbox", valid_until: "2099-01-01T00:00:00Z" })
    process.env.PAYMENTS_MODE = "live"
    expect(await whoAmI(user)).toMatchObject({ canPlan: false, passUntil: null })
    process.env.PAYMENTS_MODE = "sandbox"
    expect(await whoAmI(user)).toMatchObject({ canPlan: true, passUntil: "2099-01-01T00:00:00.000Z" })
  })
})

describe("errors", () => {
  it("keeps upstream error text in the log and gives the browser a reference", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    const fail = handle(async () => {
      throw new Error("cashfree 401: secret detail")
    })
    const res = await fail(new Request("http://x/api/verify", { headers: { "x-nf-request-id": "req-1" } }), {})
    expect(res.status).toBe(502)
    expect((await res.json()).error).toBe("Something went wrong on our side. Please try again. (ref req-1)")
    expect(log.mock.calls[0].join(" ")).toContain("secret detail")
    log.mockRestore()
  })
})
