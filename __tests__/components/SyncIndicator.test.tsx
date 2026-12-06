import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { SyncIndicator } from "@/components/shared/SyncIndicator";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useSyncStore } from "@/store/syncStore";
import { useUiStore } from "@/store/uiStore";

function renderIndicator() {
  return render(
    <TooltipProvider>
      <SyncIndicator />
    </TooltipProvider>
  );
}

describe("SyncIndicator", () => {
  beforeEach(() => {
    act(() => {
      useUiStore.setState({ language: "id" });
      useSyncStore.setState({
        provider: "disconnected",
        autoSyncEnabled: false,
        isSyncing: false,
        lastSynced: null,
      });
    });
  });

  it("renders disconnected, disabled, syncing, and synced labels in Indonesian and English", () => {
    const { rerender } = renderIndicator();
    expect(screen.getByLabelText("Penyedia backup terputus")).toBeInTheDocument();

    act(() => {
      useSyncStore.setState({ provider: "mock", autoSyncEnabled: false });
    });
    rerender(
      <TooltipProvider>
        <SyncIndicator />
      </TooltipProvider>
    );
    expect(
      screen.getByLabelText("Auto-backup lokal (mock) dinonaktifkan")
    ).toBeInTheDocument();

    act(() => {
      useSyncStore.setState({ autoSyncEnabled: true, isSyncing: true });
    });
    rerender(
      <TooltipProvider>
        <SyncIndicator />
      </TooltipProvider>
    );
    expect(screen.getByLabelText("Membuat backup lokal (mock)...")).toBeInTheDocument();

    act(() => {
      useUiStore.setState({ language: "en" });
      useSyncStore.setState({ isSyncing: false, lastSynced: Date.now() });
    });
    rerender(
      <TooltipProvider>
        <SyncIndicator />
      </TooltipProvider>
    );
    expect(
      screen.getByLabelText("Last local mock backup: less than a minute ago")
    ).toBeInTheDocument();

    act(() => {
      useSyncStore.setState({ lastSynced: Date.now() - 2 * 24 * 60 * 60 * 1000 });
    });
    rerender(
      <TooltipProvider>
        <SyncIndicator />
      </TooltipProvider>
    );
    expect(
      screen.getByLabelText("Last local mock backup: 2 days ago")
    ).toBeInTheDocument();
  });
});
