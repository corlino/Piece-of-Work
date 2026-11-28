import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"

import { isPublicPath } from "@/lib/auth/paths"

import { supabaseEnv } from "./env"

/**
 * Refreshes the Supabase session cookie on every request and redirects
 * signed-out visitors to /login. This is an optimistic check for navigation;
 * the real protection is Row Level Security on every table.
 */
export async function updateSession(request: NextRequest) {
  const { url, key } = supabaseEnv()
  let response = NextResponse.next({ request })

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value)
        response = NextResponse.next({ request })
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options)
        }
      },
    },
  })

  // Do not run code between createServerClient and getClaims(): it refreshes
  // the session, and anything in between can sign the user out at random.
  const { data } = await supabase.auth.getClaims()
  const signedIn = Boolean(data?.claims?.sub)

  const { pathname, search } = request.nextUrl

  // API routes answer 401 themselves rather than redirecting.
  if (pathname.startsWith("/api/")) return response

  if (!signedIn && !isPublicPath(pathname)) {
    const loginUrl = request.nextUrl.clone()
    loginUrl.pathname = "/login"
    loginUrl.search = ""
    if (pathname !== "/") loginUrl.searchParams.set("next", pathname + search)
    return withCookies(NextResponse.redirect(loginUrl), response)
  }

  if (signedIn && pathname === "/login") {
    const appUrl = request.nextUrl.clone()
    appUrl.pathname = "/jobs"
    appUrl.search = ""
    return withCookies(NextResponse.redirect(appUrl), response)
  }

  return response
}

/** Carry refreshed session cookies over to a redirect response. */
function withCookies(target: NextResponse, source: NextResponse) {
  for (const cookie of source.cookies.getAll()) target.cookies.set(cookie)
  return target
}
