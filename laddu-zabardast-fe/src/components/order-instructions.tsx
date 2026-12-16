import Box from "@mui/material/Box";
export function OrderInstructions({ instructions }: { instructions?: string }) {
  if (!instructions) return null;
  return (
    <Box sx={{ fontSize: "0.875rem", lineHeight: "1.25rem" }}>
      <p className="font-semibold">Order instructions</p>
      <p className="mt-1 whitespace-pre-wrap break-words text-muted-foreground">{instructions}</p>
    </Box>
  );
}
