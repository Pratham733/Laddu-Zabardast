import Box from "@mui/material/Box";
import React from "react";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface InteractiveHoverButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {}

export const InteractiveHoverButton = React.forwardRef<
  HTMLButtonElement,
  InteractiveHoverButtonProps
>(({ children, className, ...props }, ref) => {
  return (
    <button
      ref={ref}
      className={cn(
        "group relative w-auto cursor-pointer overflow-hidden rounded-full border bg-background px-6 py-2 font-semibold flex items-center justify-center gap-2",
        className,
      )}
      {...props}
    >
      {/* Initial State */}
      <Box sx={{
        display: "flex",
        alignItems: "center",
        gap: "0.5rem",
        transitionProperty: "all",
        transitionTimingFunction: "cubic-bezier(0.4, 0, 0.2, 1)",
        transitionDuration: "300ms",
        animationDuration: "300ms",
        ".group:hover &": {
          "--tw-translate-x": "3rem",
          transform: "translate(var(--tw-translate-x), var(--tw-translate-y)) rotate(var(--tw-rotate)) skewX(var(--tw-skew-x)) skewY(var(--tw-skew-y)) scaleX(var(--tw-scale-x)) scaleY(var(--tw-scale-y))",
          opacity: 0,
        },
      }}>
        <Box sx={{
          height: "0.5rem",
          width: "0.5rem",
          borderRadius: "9999px",
          backgroundColor: "hsl(var(--primary))",
          transitionProperty: "transform",
          transitionTimingFunction: "cubic-bezier(0.4, 0, 0.2, 1)",
          transitionDuration: "300ms",
          animationDuration: "300ms",
          ".group:hover &": {
            "--tw-scale-x": "100.8",
            "--tw-scale-y": "100.8",
            transform: "translate(var(--tw-translate-x), var(--tw-translate-y)) rotate(var(--tw-rotate)) skewX(var(--tw-skew-x)) skewY(var(--tw-skew-y)) scaleX(var(--tw-scale-x)) scaleY(var(--tw-scale-y))",
          },
        }} />
        <span>{children}</span>
      </Box>

      {/* Hover State */}
      <Box sx={{
        position: "absolute",
        inset: "0px",
        zIndex: 10,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: "0.5rem",
        color: "hsl(var(--primary-foreground))",
        opacity: 0,
        transitionProperty: "all",
        transitionTimingFunction: "cubic-bezier(0.4, 0, 0.2, 1)",
        transitionDuration: "300ms",
        animationDuration: "300ms",
        ".group:hover &": {
          "--tw-translate-x": "-1.25rem",
          transform: "translate(var(--tw-translate-x), var(--tw-translate-y)) rotate(var(--tw-rotate)) skewX(var(--tw-skew-x)) skewY(var(--tw-skew-y)) scaleX(var(--tw-scale-x)) scaleY(var(--tw-scale-y))",
          opacity: 1,
        },
      }}>
        <span>{children}</span>
        <ArrowRight />
      </Box>
    </button>
  );
});

InteractiveHoverButton.displayName = "InteractiveHoverButton";
