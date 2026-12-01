import { QueryProvider } from "@/components/providers/query-provider"
import { MobileBottomNav, MobileTopBar } from "@/components/shell/mobile-nav"
import { Sidebar } from "@/components/shell/sidebar"

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <QueryProvider>
      <div className="flex min-h-dvh bg-pow-off-white">
        <a
          href="#main"
          className="sr-only z-50 border-2 border-pow-black bg-pow-red px-4 py-2 font-bold focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
        >
          Skip to content
        </a>
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <MobileTopBar />
          <main
            id="main"
            className="mx-auto w-full max-w-[1600px] flex-1 px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))] md:px-8 md:pt-8 md:pb-[calc(2rem+env(safe-area-inset-bottom))]"
          >
            {children}
          </main>
        </div>
        <MobileBottomNav />
      </div>
    </QueryProvider>
  )
}
