import { StrictMode, lazy, Suspense, useEffect, type ReactNode } from "react"
import { createRoot } from "react-dom/client"
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom"
import { AuthProvider, useAuth } from "@/lib/auth"
import { PrefsProvider } from "@/lib/prefs"
import { Footer, Header } from "@/components/Header"
import Landing from "@/pages/Landing"
import "./styles.css"

// Everything past the landing page loads on demand, so the first screen is fast.
const SignIn = lazy(() => import("@/pages/SignIn"))
const Explore = lazy(() => import("@/pages/Explore"))
const Plan = lazy(() => import("@/pages/Plan"))
const Pricing = lazy(() => import("@/pages/Pricing"))
const Trip = lazy(() => import("@/pages/Trip"))
const Book = lazy(() => import("@/pages/Book"))
const Trips = lazy(() => import("@/pages/Trips"))
const Admin = lazy(() => import("@/pages/Admin"))
const Legal = lazy(() => import("@/pages/Legal"))
const NotFound = lazy(() => import("@/pages/NotFound"))

const TITLES: Record<string, string> = {
  "/signin": "Sign in", "/explore": "Explore by season", "/plan": "Plan a trip", "/pricing": "Pricing", "/legal": "Terms and privacy",
  "/trip": "Your trip", "/book": "Book your trip", "/trips": "My trips", "/admin": "Admin",
}
const HOME_TITLE = document.title

/** Names the browser tab after the page, so history, bookmarks and screen readers can tell pages apart. */
function PageTitle() {
  const { pathname } = useLocation()
  useEffect(() => {
    const page = pathname === "/" ? "" : TITLES[pathname.replace(/\/$/, "")] ?? "Page not found"
    document.title = page ? `${page} · Meridian` : HOME_TITLE
  }, [pathname])
  return null
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { session, ready } = useAuth()
  const loc = useLocation()
  if (!ready) return null
  return session ? <>{children}</> : <Navigate to={`/signin?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <PrefsProvider>
      <AuthProvider>
        <PageTitle />
        <Header />
        <main>
          <Suspense fallback={<div className="wrap" style={{ padding: 48 }}><div className="skeleton" style={{ height: 240 }} /></div>}>
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route path="/signin" element={<SignIn />} />
              <Route path="/explore" element={<Explore />} />
              <Route path="/plan" element={<Plan />} />
              <Route path="/pricing" element={<Pricing />} />
              <Route path="/legal" element={<Legal />} />
              <Route path="/trip" element={<RequireAuth><Trip /></RequireAuth>} />
              <Route path="/book" element={<RequireAuth><Book /></RequireAuth>} />
              <Route path="/trips" element={<RequireAuth><Trips /></RequireAuth>} />
              <Route path="/admin" element={<RequireAuth><Admin /></RequireAuth>} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </main>
        <Footer />
      </AuthProvider>
      </PrefsProvider>
    </BrowserRouter>
  </StrictMode>,
)
