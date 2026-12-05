import { Suspense } from "react";
import { Outlet } from "react-router";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import { Toaster } from "@/components/ui/sonner";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { useAutoSync } from "@/hooks/useAutoSync";
import { useNotificationScheduler } from "@/hooks/useNotificationScheduler";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { useUiStore } from "@/store/uiStore";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { RouteLoader } from "@/components/ui/RouteLoader";

export function AppLayout() {
  useKeyboardShortcuts();
  useAutoSync();
  useNotificationScheduler();

  const sidebarCollapsed = useUiStore((state) => state.sidebarCollapsed);
  const setSidebarCollapsed = useUiStore((state) => state.setSidebarCollapsed);

  return (
    <TooltipProvider delay={200}>
      <SidebarProvider
        open={!sidebarCollapsed}
        onOpenChange={(open) => setSidebarCollapsed(!open)}
      >
        <Sidebar />
        <SidebarInset className="min-w-0 overflow-x-clip">
          <Topbar />
          <div className="flex flex-1 flex-col overflow-y-auto p-4 md:p-6 lg:p-8">
            <div className="mx-auto w-full max-w-7xl flex-1">
              <ErrorBoundary>
                <div className="view-enter">
                  <Suspense fallback={<RouteLoader />}>
                    <Outlet />
                  </Suspense>
                </div>
              </ErrorBoundary>
            </div>
          </div>
        </SidebarInset>
        <Toaster position="bottom-right" className="toast" />
      </SidebarProvider>
    </TooltipProvider>
  );
}
