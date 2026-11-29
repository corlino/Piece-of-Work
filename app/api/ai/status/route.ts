import { configuredProviders, modelId } from "@/features/ai/server/call-ai"
import { signedIn } from "@/features/ai/server/respond"

/** GET /api/ai/status: which providers have keys, and their model ids (no secrets). */
export async function GET() {
  const supabase = await signedIn()
  if (!supabase) return Response.json({ error: "Sign in first" }, { status: 401 })
  const providers = configuredProviders()
  return Response.json({
    providers,
    models: { gemini: modelId("gemini"), groq: modelId("groq") },
  })
}
