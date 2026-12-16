import { layoutMedia } from "@/constants/layout";
import { useStorefront } from "@/context/storefront-context";
//src/components/layout/navbar.tsx

import Link from "next/link";
import Image from "next/image";
import {
  ShoppingCart,
  Package,
  Store,
  User,
  Menu,
  LogOut,
  Home as HomeIcon,
  History,
  Search,
  LogIn,
  UserPlus,
  ShieldCheck,
  Heart,
} from "lucide-react";
import { Button, Box } from "@mui/material";
import { Input } from "@/components/ui/input";
import { useCart, useAuth, toast } from "@/hooks";
import { Badge } from "@/components/ui/badge";
import { useState } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetTrigger,
  SheetClose,
} from "@/components/ui/sheet";
import { Separator } from "@/components/ui/separator";
import { useRouter, usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils"; // Import cn utility
import { CoolMode } from "@/components/animations/CoolMode";
import { NavbarSearch } from "./navbar-search";
import { ScrollProgress } from "@/components/layout/ScrollProgress";
import { ShimmerButton } from "@/components/magicui/shimmer-button";
import { Meteors } from "@/components/magicui/meteors";

// Animation for hover/tap on interactive elements
const interactiveVariants = {
  hover: { scale: 1.05, transition: { duration: 0.2 } }, // Faster transition on hover
  tap: { scale: 0.95 },
};

export function Navbar() {
  const { hiddenShortcuts } = useStorefront();
  const { cart } = useCart();
  const { user, token, logout, isUserAdmin } = useAuth();
  const router = useRouter(); // Initialize router
  const pathname = usePathname(); // Get current pathname
  const itemCount = cart.reduce((count, item) => count + item.quantity, 0);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  // Use the logout function from AuthContext and redirect to /login
  const handleLogout = async () => {
    try {
      await logout();
    } catch (e) {
      console.error("Logout error:", e);
    }
    toast({
      title: "Logged Out",
      description: "You have been successfully logged out.",
    });
    router.push("/login");
  };

  function navigateToSearch(query: string) {
    router.push(`/search?q=${encodeURIComponent(query)}`);
  }

  // Function to handle navigation to protected routes
  const handleProtectedRoute = (path: string) => {
    // Check authentication status using the token from context
    if (!token) {
      // Check token instead of user object
      toast({
        title: "Login Required",
        description: "Please log in to access this page.",
        variant: "destructive",
      });
      router.push(`/login?redirect=${encodeURIComponent(path)}`); // Redirect to login, passing current path
    } else {
      router.push(path);
    }
  };

  return (
    <>
      <motion.header // Animate the header itself slightly on load
        initial={{ y: -30, opacity: 0 }} // Start slightly higher
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.4, ease: "easeOut" }} // Slightly faster
        // Apply gradient background from footer
        className="sticky top-0 z-50 w-full border-b border-white/10 bg-orange-600 text-white"
      >
        <Box sx={{
          width: "100%",
          [layoutMedia.sm]: { maxWidth: "640px" },
          [layoutMedia.md]: { maxWidth: "768px", paddingLeft: "1.5rem", paddingRight: "1.5rem" },
          [layoutMedia.lg]: { maxWidth: "1024px" },
          [layoutMedia.xl]: { maxWidth: "1280px" },
          [layoutMedia.xxl]: { maxWidth: "1536px" },
          display: "flex",
          height: "4rem",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "0.5rem",
          px: "1rem",
        }}>
          <Box sx={{ display: "flex", flexShrink: 0, alignItems: "center", gap: "1rem", [layoutMedia.md]: { gap: "1.5rem" } }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: "1rem" }}>
              <Box component={motion.div}
                variants={interactiveVariants}
                whileHover="hover"
                whileTap="tap"
              >
                <Link
                  href={
                    Boolean(
                      user && pathname !== "/login" && pathname !== "/signup",
                    )
                      ? "/"
                      : "/login"
                  }
                  className="flex shrink-0 items-center gap-2.5 md:mr-2"
                >
                  <Box sx={{
                    display: "flex",
                    height: "3rem",
                    width: "3rem",
                    alignItems: "center",
                    justifyContent: "center",
                    overflow: "hidden",
                    borderRadius: "9999px",
                    backgroundColor: "rgb(255 255 255)",
                  }}>
                    <Image
                      src="/images/logo.png"
                      alt="Laddu Zabardast Logo"
                      width={40}
                      height={40}
                      className="object-cover"
                    />
                  </Box>
                </Link>
              </Box>

              {Boolean(
                user && pathname !== "/login" && pathname !== "/signup",
              ) && (
                <nav className="hidden items-center gap-6 text-sm font-medium md:flex">
                  <Box component={motion.div}
                    variants={interactiveVariants}
                    whileHover="hover"
                    whileTap="tap"
                  >
                    <Link
                      href="/"
                      className="group relative px-2 py-1 transition-all duration-300 text-white/90 hover:text-white flex items-center gap-2"
                    >
                      <span className="absolute inset-x-0 -bottom-0.5 h-0.5 bg-white transform scale-x-0 group-hover:scale-x-100 transition-transform origin-left rounded-full"></span>
                      <HomeIcon className="h-4 w-4 group-hover:rotate-12 transition-transform" />
                      <span className="relative">
                        Home
                        <span className="absolute -inset-x-2 -inset-y-1 scale-75 bg-white/10 opacity-0 group-hover:opacity-100 group-hover:scale-100 transition-all duration-200 rounded-lg -z-10"></span>
                      </span>
                    </Link>
                  </Box>
                  <Box component={motion.div}
                    variants={interactiveVariants}
                    whileHover="hover"
                    whileTap="tap"
                  >
                    <Link
                      href="/shop"
                      className="group relative px-2 py-1 transition-all duration-300 text-white/90 hover:text-white flex items-center gap-2"
                    >
                      <span className="absolute inset-x-0 -bottom-0.5 h-0.5 bg-white transform scale-x-0 group-hover:scale-x-100 transition-transform origin-left rounded-full"></span>
                      <Store className="h-4 w-4 group-hover:rotate-12 transition-transform" />
                      <span className="relative">
                        Shop
                        <span className="absolute -inset-x-2 -inset-y-1 scale-75 bg-white/10 opacity-0 group-hover:opacity-100 group-hover:scale-100 transition-all duration-200 rounded-lg -z-10"></span>
                      </span>
                    </Link>
                  </Box>
                </nav>
              )}
            </Box>
          </Box>

          <Box sx={{
            display: "flex",
            minWidth: "0px",
            flex: "1 1 0%",
            alignItems: "center",
            justifyContent: "flex-end",
            gap: "0.5rem",
            [layoutMedia.sm]: { gap: "1rem" },
          }}>
            {Boolean(
              user && pathname !== "/login" && pathname !== "/signup",
            ) && (
              <>
                <NavbarSearch onSearch={navigateToSearch} />
              </>
            )}

            <Box
              initial="hidden"
              animate="show"
              variants={{
                hidden: { opacity: 0 },
                show: {
                  opacity: 1,
                  transition: { staggerChildren: 0.1, delayChildren: 0.3 },
                },
              }}
              component={motion.div} sx={{
              display: "flex",
              flexShrink: 0,
              alignItems: "center",
              gap: "0.25rem",
              [layoutMedia.sm]: { gap: "0.5rem" },
            }}
            >
              {user && (
                <Button type="button" aria-label="Search products" onClick={() => setMobileSearchOpen(true)}
                  sx={{ display: { xs: "inline-flex", sm: "none" }, color: "white", minWidth: 44, width: 44, height: 44, borderRadius: 2 }}>
                  <Search className="h-5 w-5" />
                </Button>
              )}

              {Boolean(
                !user || pathname === "/login" || pathname === "/signup",
              ) && (
                <Box component={motion.div}
                  variants={interactiveVariants}
                  whileHover="hover"
                  whileTap="tap"
                >
                  <Link
                    href={pathname === "/signup" ? "/login" : "/signup"}
                    className="px-4 py-1.5 rounded-full border border-white/60 text-white hover:bg-white hover:text-orange-600 font-semibold text-xs sm:text-sm transition-all duration-200 shadow-sm"
                  >
                    {pathname === "/signup" ? "Log In" : "Sign Up"}
                  </Link>
                </Box>
              )}

              {Boolean(
                user && pathname !== "/login" && pathname !== "/signup",
              ) && (
                <Box component={motion.div}
                  variants={interactiveVariants}
                  whileHover="hover"
                  whileTap="tap"
                >
                  <Button
                    variant="text"
                    size="small"
                    sx={{ color: "white", minWidth: 44, width: 44, height: 44, borderRadius: 2 }}
                    className="relative group text-white hover:bg-white/10 hover:text-white"
                    onClick={() => router.push("/cart")}
                  >
                    <Box sx={{
                      position: "absolute",
                      inset: "0px",
                      "--tw-scale-x": "0",
                      "--tw-scale-y": "0",
                      transform: "translate(var(--tw-translate-x), var(--tw-translate-y)) rotate(var(--tw-rotate)) skewX(var(--tw-skew-x)) skewY(var(--tw-skew-y)) scaleX(var(--tw-scale-x)) scaleY(var(--tw-scale-y))",
                      borderRadius: "9999px",
                      backgroundColor: "rgb(255 255 255 / 0.05)",
                      transitionProperty: "transform",
                      transitionTimingFunction: "cubic-bezier(0.4, 0, 0.2, 1)",
                      transitionDuration: "200ms",
                      animationDuration: "200ms",
                      ".group:hover &": {
                        "--tw-scale-x": "1",
                        "--tw-scale-y": "1",
                        transform: "translate(var(--tw-translate-x), var(--tw-translate-y)) rotate(var(--tw-rotate)) skewX(var(--tw-skew-x)) skewY(var(--tw-skew-y)) scaleX(var(--tw-scale-x)) scaleY(var(--tw-scale-y))",
                      },
                    }} />
                    <ShoppingCart className="h-5 w-5 transform group-hover:scale-110 transition-transform duration-200" />

                    {itemCount > 0 && (
                      <Box component={motion.div}
                        initial={{ scale: 0, y: 10 }}
                        animate={{ scale: 1, y: 0 }}
                        exit={{ scale: 0, y: 10 }}
                        transition={{
                          type: "spring",
                          stiffness: 500,
                          damping: 30,
                          bounce: 0.5,
                        }}
                      >
                        <Badge
                          variant="destructive"
                          className="absolute -top-2 -right-2 h-5 min-w-[1.25rem] 
                                            justify-center rounded-full p-1 text-xs font-bold
                                            animate-pulse shadow-lg shadow-red-500/20
                                            border border-white/20"
                        >
                          {itemCount > 99 ? "99+" : itemCount}
                        </Badge>
                      </Box>
                    )}

                    <span className="absolute inset-0 rounded-full bg-white/20 opacity-0 group-hover:animate-ping" />
                    <span className="sr-only">View Cart</span>
                  </Button>
                </Box>
              )}

              {Boolean(
                user && pathname !== "/login" && pathname !== "/signup",
              ) && (
                <Box component={motion.div}
                  variants={interactiveVariants}
                  whileHover="hover"
                  whileTap="tap"
                >
                  <Sheet>
                    <SheetTrigger asChild>
                      <Button
                        variant="text"
                        size="small"
                        sx={{ color: "white", minWidth: 44, width: 44, height: 44, borderRadius: 2 }}
                        className="relative group hover:bg-white/10 hover:text-white overflow-hidden"
                      >
                        <Box sx={{
                          position: "absolute",
                          inset: "0px",
                          borderRadius: "9999px",
                          backgroundImage: "linear-gradient(to right, var(--tw-gradient-stops))",
                          "--tw-gradient-from": "rgb(255 255 255 / 0.05) var(--tw-gradient-from-position)",
                          "--tw-gradient-stops": "var(--tw-gradient-from), var(--tw-gradient-to)",
                          "--tw-gradient-to": "rgb(255 255 255 / 0.2) var(--tw-gradient-to-position)",
                          opacity: 0,
                          transitionProperty: "opacity",
                          transitionTimingFunction: "cubic-bezier(0.4, 0, 0.2, 1)",
                          transitionDuration: "300ms",
                          animationDuration: "300ms",
                          ".group:hover &": { opacity: 1 },
                        }} />
                        <Menu className="h-5 w-5" />
                        <Box sx={{
                          position: "absolute",
                          inset: "0px",
                          "--tw-scale-x": "0",
                          "--tw-scale-y": "0",
                          transform: "translate(var(--tw-translate-x), var(--tw-translate-y)) rotate(var(--tw-rotate)) skewX(var(--tw-skew-x)) skewY(var(--tw-skew-y)) scaleX(var(--tw-scale-x)) scaleY(var(--tw-scale-y))",
                          borderRadius: "9999px",
                          borderWidth: "1px",
                          borderColor: "rgb(255 255 255 / 0.2)",
                          transitionProperty: "transform",
                          transitionTimingFunction: "cubic-bezier(0.4, 0, 0.2, 1)",
                          transitionDuration: "200ms",
                          animationDuration: "200ms",
                          ".group:hover &": {
                            "--tw-scale-x": "1",
                            "--tw-scale-y": "1",
                            transform: "translate(var(--tw-translate-x), var(--tw-translate-y)) rotate(var(--tw-rotate)) skewX(var(--tw-skew-x)) skewY(var(--tw-skew-y)) scaleX(var(--tw-scale-x)) scaleY(var(--tw-scale-y))",
                          },
                        }} />
                        <span className="absolute inset-0 rounded-full bg-white/10 opacity-0 group-hover:animate-ping" />
                        <span className="sr-only">Open menu</span>
                      </Button>
                    </SheetTrigger>
                    <SheetContent
                      side="right"
                      className="w-[min(88vw,340px)] overflow-y-auto bg-background text-foreground"
                    >
                      <SheetHeader className="mb-4">
                        <SheetTitle className="text-lg font-semibold text-primary">
                          {user ? "My Account" : "Menu"}
                        </SheetTitle>
                        <SheetDescription>Shop, manage orders, and make yourself at home.</SheetDescription>
                      </SheetHeader>

                      <nav className="flex flex-col gap-1">
                        {" "}
                        {[
                          { href: "/", label: "Home", icon: HomeIcon },
                          { href: "/shop", label: "Shop", icon: Store },
                          ...(!hiddenShortcuts.includes("custom-box") ? [{ href: "/build-a-box", label: "Create Your Box", icon: Package }] : []),
                        ].map(({ href, label, icon: Icon }) => (
                          <SheetClose asChild key={href}>
                            <Link href={href} className="flex min-h-11 items-center rounded-lg px-4 py-3 text-sm font-medium hover:bg-accent">
                              <Icon className="mr-3 h-5 w-5" />{label}
                            </Link>
                          </SheetClose>
                        ))}
                        <Separator className="my-2" />
                        {user ? (
                          <>
                            <SheetClose asChild>
                              <Link
                                href="/profile"
                                className="flex items-center px-4 py-3 rounded-md hover:bg-accent text-base"
                              >
                                <User className="mr-3 h-5 w-5" />
                                Profile
                              </Link>
                            </SheetClose>

                            <SheetClose asChild>
                              <Link
                                href="/orders"
                                className="flex items-center px-4 py-3 rounded-md hover:bg-accent text-base"
                              >
                                <History className="mr-3 h-5 w-5" />
                                Orders
                              </Link>
                            </SheetClose>

                            <SheetClose asChild>
                              <Link
                                href="/wishlist"
                                className="flex items-center px-4 py-3 rounded-md hover:bg-accent text-base"
                              >
                                <Heart className="mr-3 h-5 w-5" />
                                Wishlist
                              </Link>
                            </SheetClose>
                          </>
                        ) : (
                          <>
                            <SheetClose asChild>
                              <Link
                                href={`/login?redirect=${encodeURIComponent(pathname ?? "/")}`}
                                className="flex items-center px-4 py-3 rounded-md hover:bg-accent text-base"
                              >
                                <LogIn className="mr-3 h-5 w-5" />
                                Login
                              </Link>
                            </SheetClose>

                            <SheetClose asChild>
                              <Link
                                href={`/signup?redirect=${encodeURIComponent(pathname ?? "/")}`}
                                className="flex items-center px-4 py-3 rounded-md hover:bg-accent text-base"
                              >
                                <UserPlus className="mr-3 h-5 w-5" />
                                Sign Up
                              </Link>
                            </SheetClose>
                          </>
                        )}
                        {user && isUserAdmin() && (
                          <>
                            <Separator className="my-3" />
                            <SheetClose asChild>
                              <Link
                                href="/admin"
                                className="flex items-center px-4 py-3 rounded-md hover:bg-accent text-base"
                              >
                                <ShieldCheck className="mr-3 h-5 w-5" />
                                Admin Dashboard
                              </Link>
                            </SheetClose>
                          </>
                        )}
                        {user && (
                          <>
                            <Separator className="my-3" />
                            <SheetClose asChild>
                              <button
                                type="button"
                                onClick={handleLogout}
                                className="flex items-center px-4 py-3 rounded-md w-full text-left text-base text-destructive hover:bg-destructive/10"
                              >
                                <LogOut className="mr-3 h-5 w-5" />
                                Logout
                              </button>
                            </SheetClose>
                          </>
                        )}
                      </nav>
                      <Box sx={{ marginTop: "1.5rem", borderTopWidth: "1px", paddingTop: "1rem" }}>
                        <p className="mb-3 text-sm font-semibold">Appearance</p>
                        <ThemeToggle />
                      </Box>
                    </SheetContent>
                  </Sheet>
                </Box>
              )}
            </Box>
          </Box>
        </Box>
      </motion.header>
      <Sheet open={mobileSearchOpen} onOpenChange={setMobileSearchOpen}>
        <SheetContent side="top" className="mx-auto max-w-xl rounded-b-2xl bg-background px-4 pb-6 pt-6">
          <SheetHeader className="mb-4 text-left">
            <SheetTitle>Search products</SheetTitle>
            <SheetDescription>Find your favourite laddus, pickles, and gift boxes.</SheetDescription>
          </SheetHeader>
          <form role="search" onSubmit={(event) => {
            event.preventDefault();
            const query = new FormData(event.currentTarget).get("query");
            if (typeof query !== "string" || !query.trim()) return;
            setMobileSearchOpen(false);
            navigateToSearch(query.trim());
          }} className="flex gap-2">
            <Input name="query" type="search" autoFocus required aria-label="Search products" placeholder="Search laddus, pickles..." className="h-11 min-w-0 flex-1 rounded-lg" />
            <Button type="submit" variant="contained" sx={{ borderRadius: 2, minHeight: 44, boxShadow: "none", textTransform: "none" }}>Search</Button>
          </form>
        </SheetContent>
      </Sheet>
      <ScrollProgress className="top-16 h-0.5 bg-none bg-orange-300" />
    </>
  );
}
