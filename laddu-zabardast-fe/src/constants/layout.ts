// Match the storefront's existing Tailwind breakpoints during the MUI migration.
export const layoutMedia = {
  sm: "@media (min-width: 640px)",
  md: "@media (min-width: 768px)",
  lg: "@media (min-width: 1024px)",
  xl: "@media (min-width: 1280px)",
  xxl: "@media (min-width: 1536px)",
} as const;

export const storefrontContainer = {
  width: "100%",
  mx: "auto",
  [layoutMedia.sm]: { maxWidth: "640px" },
  [layoutMedia.md]: { maxWidth: "768px" },
  [layoutMedia.lg]: { maxWidth: "1024px" },
  [layoutMedia.xl]: { maxWidth: "1280px" },
  [layoutMedia.xxl]: { maxWidth: "1536px" },
} as const;
