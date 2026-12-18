import { useState } from "react";
import { Outlet, useOutletContext } from "react-router-dom";
import { DocumentsProvider } from "../context/DocumentsContext";
import Sidebar from "./Sidebar";

export interface LayoutContext {
  openSidebar: () => void;
}

export function useLayout() {
  return useOutletContext<LayoutContext>();
}

export default function AppLayout() {
  const [open, setOpen] = useState(false);
  const context: LayoutContext = { openSidebar: () => setOpen(true) };

  return (
    <DocumentsProvider>
      <div className="app">
        <div className={`sidebar-backdrop${open ? " open" : ""}`} onClick={() => setOpen(false)} />
        <Sidebar open={open} onClose={() => setOpen(false)} />
        <main className="main">
          <Outlet context={context} />
        </main>
      </div>
    </DocumentsProvider>
  );
}
