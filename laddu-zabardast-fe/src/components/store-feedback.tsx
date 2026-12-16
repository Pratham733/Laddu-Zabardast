import Box from "@mui/material/Box";
import { Link } from "react-router-dom";
import { AlertCircle, Loader2, PackageSearch, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button-new";

export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return <Box role="status" sx={{
    display: "flex",
    minHeight: "10rem",
    alignItems: "center",
    justifyContent: "center",
    gap: "0.75rem",
    py: "2.5rem",
    fontSize: "0.875rem",
    lineHeight: "1.25rem",
    color: "hsl(var(--muted-foreground))",
  }}><Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />{label}</Box>;
}
export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <Box role="alert" sx={{
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "0.75rem",
    borderRadius: "0.75rem",
    borderWidth: "1px",
    borderColor: "hsl(var(--destructive) / 0.25)",
    backgroundColor: "hsl(var(--destructive) / 0.05)",
    padding: "1.25rem",
  }}>
    <p className="flex items-start gap-2 text-sm"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />{message}</p>
    <Button variant="outline" className="h-11" onClick={onRetry}><RefreshCw />Try again</Button>
  </Box>;
}
export function EmptyState({ title, description, href, action }: { title: string; description: string; href?: string; action?: string }) {
  return <Box sx={{
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    borderRadius: "0.75rem",
    borderWidth: "1px",
    borderStyle: "dashed",
    px: "1.25rem",
    py: "3rem",
    textAlign: "center",
  }}>
    <PackageSearch className="mb-4 h-8 w-8 text-orange-600" aria-hidden="true" />
    <h2 className="text-lg font-semibold">{title}</h2><p className="mt-2 max-w-sm text-sm text-muted-foreground">{description}</p>
    {href && action && <Button asChild className="mt-5 h-11 rounded-lg bg-orange-700 text-white hover:bg-orange-800"><Link to={href}>{action}</Link></Button>}
  </Box>;
}
export function StatusBadge({ status }: { status: string }) {
  const tone = ["paid", "completed", "delivered", "available"].includes(status) ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
    : ["cancelled", "failed", "unavailable"].includes(status) ? "bg-red-500/10 text-red-700 dark:text-red-300"
    : status === "shipped" ? "bg-blue-500/10 text-blue-700 dark:text-blue-300" : "bg-amber-500/10 text-amber-800 dark:text-amber-300";
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium capitalize ${tone}`}>{status}</span>;
}
