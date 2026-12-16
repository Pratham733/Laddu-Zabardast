import Box from "@mui/material/Box";
import { Component, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { ErrorState } from "@/components/store-feedback";

class PageBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed ? <Box sx={{
      mx: "auto",
      maxWidth: "32rem",
      px: "1rem",
      py: "2.5rem",
    }}><ErrorState message="This page could not be opened. Check your connection and try again." onRetry={() => window.location.reload()} /></Box> : this.props.children;
  }
}
export function RouteBoundary({ children }: { children: ReactNode }) {
  const location = useLocation();
  return <PageBoundary key={location.pathname + location.search}>{children}</PageBoundary>;
}
