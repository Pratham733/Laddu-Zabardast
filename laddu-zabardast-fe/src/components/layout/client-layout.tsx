import Box from "@mui/material/Box";
import React, { useState, useEffect, useMemo } from "react";
import { AuthProvider } from "@/context/auth-context";
import { StorefrontProvider } from "@/context/storefront-context";
import { CartProvider } from "@/context/cart-context";
import { WishlistProvider } from "@/context/wishlist-context";
import { ThemeProvider } from "@/context/theme-provider";
import { Toaster } from "@/components/ui/toaster";
import { Navbar } from "./navbar";
import { ContactFooter } from "./contact-footer";
import { BackgroundLaddu } from "@/components/animations/BackgroundLaddu";
import {
  createTheme,
  ThemeProvider as MuiThemeProvider,
} from "@mui/material/styles";
import { useTheme } from "next-themes";
import { Link, useLocation } from "react-router-dom";
import { THEMES } from "@/utils/constants";
import { Capacitor } from "@capacitor/core";
import { House, Store, ClipboardList, UserRound } from "lucide-react";

interface ClientLayoutProps {
  children: React.ReactNode;
}

const mobileLinks = [
  { path: "/", label: "Home", icon: House },
  { path: "/shop", label: "Shop", icon: Store },
  { path: "/orders", label: "Orders", icon: ClipboardList },
  { path: "/profile", label: "Profile", icon: UserRound },
];

function MuiThemeAppWrapper({ children }: { children: React.ReactNode }) {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const muiTheme = useMemo(() => {
    const isDark = mounted && resolvedTheme === "dark";
    return createTheme({
      palette: {
        mode: isDark ? THEMES.DARK : THEMES.LIGHT,
        primary: {
          main: isDark ? "rgb(249, 115, 22)" : "rgb(234, 102, 17)", // Saffron orange - hex #f97316 vs #ea580c / #e07a1b
          contrastText: "#ffffff",
        },
        background: {
          default: isDark ? "#09090b" : "#fafaf9",
          paper: isDark ? "#18181b" : "#ffffff",
        },
        text: {
          primary: isDark ? "#fafafa" : "#1c1917",
          secondary: isDark ? "#a1a1aa" : "#78716c",
        },
      },
      typography: {
        fontFamily: "var(--font-geist-sans), Arial, sans-serif",
      },
      shape: {
        borderRadius: 8,
      },
      components: {
        MuiButton: {
          defaultProps: {
            disableElevation: true,
          },
          styleOverrides: {
            root: {
              borderRadius: "8px",
              textTransform: "none",
              fontWeight: 600,
              padding: "6px 16px",
              fontFamily: "var(--font-geist-sans), Arial, sans-serif",
              transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
            },
            contained: {
              backgroundColor: isDark
                ? "rgb(249, 115, 22)"
                : "rgb(234, 102, 17)",
              color: "#ffffff",
              "&:hover": {
                backgroundColor: isDark
                  ? "rgb(234, 88, 12)"
                  : "rgb(194, 65, 12)",
              },
            },
            outlined: {
              borderColor: isDark
                ? "rgba(249, 115, 22, 0.4)"
                : "rgba(234, 102, 17, 0.4)",
              color: isDark ? "rgb(249, 115, 22)" : "rgb(234, 102, 17)",
              borderWidth: "1.5px",
              "&:hover": {
                borderWidth: "1.5px",
                borderColor: isDark ? "rgb(249, 115, 22)" : "rgb(234, 102, 17)",
                backgroundColor: isDark
                  ? "rgba(249, 115, 22, 0.08)"
                  : "rgba(234, 102, 17, 0.08)",
              },
            },
            text: {
              color: isDark ? "rgb(249, 115, 22)" : "rgb(234, 102, 17)",
              "&:hover": {
                backgroundColor: isDark
                  ? "rgba(249, 115, 22, 0.08)"
                  : "rgba(234, 102, 17, 0.08)",
              },
            },
          },
        },
      },
    });
  }, [resolvedTheme, mounted]);

  return <MuiThemeProvider theme={muiTheme}>{children}</MuiThemeProvider>;
}

export function ClientLayout({ children }: ClientLayoutProps) {
  const { pathname } = useLocation();
  const route = pathname.replace(/\/+$/, "");
  const isAccountPage = route === "/login" || route === "/signup" || route === "/google-sign-in" ||
    route === "/forgot-password" || route === "/reset-password";
  const hasCheckoutBar = route === "/cart" || route === "/checkout";
  const showMobileNav = Capacitor.isNativePlatform() && !isAccountPage;
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      <MuiThemeAppWrapper>
        <AuthProvider>
          <CartProvider>
            <WishlistProvider>
              <StorefrontProvider>
                <Box sx={{
                  position: "relative",
                  minHeight: "100vh",
                  display: "flex",
                  flexDirection: "column",
                  backgroundColor: isAccountPage ? undefined : "hsl(var(--background))",
                  "--mobile-nav-height": showMobileNav ? "calc(4rem + 1px + env(safe-area-inset-bottom))" : undefined,
                  paddingBottom: showMobileNav ? "var(--mobile-nav-height)" : undefined,
                }}>
                  {isAccountPage && <BackgroundLaddu />}
                  {!isAccountPage && <Navbar />}
                  <main className={`flex-1 container mx-auto relative ${hasCheckoutBar ? "z-20" : "z-10"} ${isAccountPage ? "px-4 py-8" : "px-0 py-4 sm:px-4 sm:py-8"}`}>
                    {children}
                  </main>
                  <footer id="store-contact" className={`relative z-10 mt-auto scroll-mt-20 px-4 py-5 text-center text-sm text-muted-foreground ${hasCheckoutBar ? "pb-24 lg:pb-5" : ""}`}>
                    <ContactFooter />
                    <nav aria-label="Privacy and account links" className="mb-2 flex flex-wrap justify-center gap-x-4 gap-y-2">
                      <Link to="/privacy-policy" className="underline underline-offset-4">Privacy policy</Link>
                      <Link to="/delete-account" className="underline underline-offset-4">Account deletion</Link>
                    </nav>
                    <p>© {new Date().getFullYear()} Laddu Zabardast. All rights reserved.</p>
                  </footer>
                  {showMobileNav && <nav aria-label="Main navigation" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t bg-background pb-[env(safe-area-inset-bottom)] shadow-md">
                    {mobileLinks.map(({ path, label, icon: Icon }) => {
                      const active = (route || "/") === path || (path === "/shop" && (route.startsWith("/product/") || route === "/search"));
                      return <Link key={path} to={path} aria-current={active ? "page" : undefined}
                        className={`flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium ${active ? "text-primary" : "text-muted-foreground"}`}>
                        <Icon className="h-5 w-5" aria-hidden="true" />{label}
                      </Link>;
                    })}
                  </nav>}
                </Box>
                <Toaster />
              </StorefrontProvider>
            </WishlistProvider>
          </CartProvider>
        </AuthProvider>
      </MuiThemeAppWrapper>
    </ThemeProvider>
  );
}
