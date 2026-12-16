import { forwardRef, type ComponentPropsWithoutRef } from "react";
import MuiBox from "@mui/material/Box";

type LayoutSlotProps = Omit<ComponentPropsWithoutRef<typeof MuiBox>, "className"> & {
  utilityClasses?: string;
};

// Radix and Embla slots expose classes to consumers. Keep their existing CSS
// selectors and overrides on the same element while using a MUI layout root.
export const LayoutSlot = forwardRef<HTMLDivElement, LayoutSlotProps>(
  ({ utilityClasses, ...props }, ref) => <MuiBox ref={ref} className={utilityClasses} {...props} />,
);
LayoutSlot.displayName = "LayoutSlot";
