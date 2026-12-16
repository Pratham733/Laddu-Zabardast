//src/app/signup/page.tsx

import Box from "@mui/material/Box";
import { layoutMedia, storefrontContainer } from "@/constants/layout";
import { GoogleSignIn } from "@/components/google-sign-in";
import { useState, useEffect } from "react";
import { safeReturnTo } from "@/lib/navigation";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { useAuth, toast } from "@/hooks";
import { UserPlus, Mail, Lock, LoaderCircle, Eye, EyeOff } from "lucide-react";
import { Button as SubmitButton } from "@/components/ui/button-new";
import { signup } from "@/routes/auth";
import { getUser } from "@/queries";
import { Button } from "@mui/material";
import { MailOpen } from "lucide-react";
import { signupSchema, type SignupFormValues } from "@/schema";

const ImpressiveLamp = () => (
  <Box sx={{
    position: "relative",
    marginBottom: "1rem",
    display: "flex",
    userSelect: "none",
    flexDirection: "column",
    alignItems: "center",
  }}>
    <Box sx={{
      position: "absolute",
      top: "50%",
      left: "50%",
      height: "200px",
      width: "200px",
      "--tw-translate-x": "-50%",
      "--tw-translate-y": "-50%",
      transform: "translate(var(--tw-translate-x), var(--tw-translate-y)) rotate(var(--tw-rotate)) skewX(var(--tw-skew-x)) skewY(var(--tw-skew-y)) scaleX(var(--tw-scale-x)) scaleY(var(--tw-scale-y))",
      animation: "pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite",
      borderRadius: "9999px",
      backgroundColor: "rgb(254 249 195 / 0.3)",
      "--tw-blur": "blur(64px)",
      filter: "var(--tw-blur) var(--tw-brightness) var(--tw-contrast) var(--tw-grayscale) var(--tw-hue-rotate) var(--tw-invert) var(--tw-saturate) var(--tw-sepia) var(--tw-drop-shadow)",
    }} />

    <svg
      width="120"
      height="160"
      viewBox="0 0 120 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="animate-float"
    >
      <path d="M40,10 Q60,0 80,10" stroke="#444" strokeWidth="3" fill="none" />
      <path d="M60,0 V30" stroke="#666" strokeWidth="4" />
      <g transform="rotate(-15 60 50)">
        <ellipse cx="60" cy="50" rx="30" ry="15" fill="url(#lampGradient)" />
        <ellipse cx="60" cy="48" rx="25" ry="12" fill="#2a2a2a" />
      </g>

      <circle
        cx="60"
        cy="60"
        r="8"
        fill="url(#bulbGradient)"
        className="animate-glow"
      >
        <animate
          attributeName="opacity"
          values="0.8;1;0.8"
          dur="2s"
          repeatCount="indefinite"
        />
      </circle>

      <g className="light-beam">
        <path
          d="M30,65 L90,65 L100,150 L20,150"
          fill="url(#beamGradient)"
          opacity="0.4"
          className="animate-pulse"
        />
        <path
          d="M45,65 L75,65 L80,150 L40,150"
          fill="url(#beamGradient)"
          opacity="0.3"
        />
        <path
          d="M55,65 L65,65 L67,150 L53,150"
          fill="url(#beamGradient)"
          opacity="0.2"
        />
      </g>

      <circle cx="60" cy="40" r="2" fill="gold" className="animate-ping" />
      <path d="M45,45 Q60,40 75,45" stroke="#888" strokeWidth="1" fill="none" />

      <defs>
        <radialGradient id="lampGradient" cx="50%" cy="50%" r="50%">
          <stop offset="80%" stopColor="#333" />
          <stop offset="100%" stopColor="#111" />
        </radialGradient>

        <radialGradient id="bulbGradient" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff7d6" />
          <stop offset="50%" stopColor="#ffe766" />
          <stop offset="100%" stopColor="#ffcd00" />
        </radialGradient>

        <linearGradient id="beamGradient" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="rgba(255, 247, 214, 0.6)" />
          <stop offset="100%" stopColor="rgba(255, 247, 214, 0)" />
        </linearGradient>
      </defs>
    </svg>

    <Box sx={{
      transform: "rotate(-15deg)",
      position: "absolute",
      left: "-0.5rem",
      top: "50%",
      height: "80px",
      width: "2px",
      backgroundImage: "linear-gradient(to bottom, var(--tw-gradient-stops))",
      "--tw-gradient-from": "rgb(254 240 138 / 0.5) var(--tw-gradient-from-position)",
      "--tw-gradient-stops": "var(--tw-gradient-from), var(--tw-gradient-to)",
      "--tw-gradient-to": "transparent var(--tw-gradient-to-position)",
    }}></Box>
    <Box sx={{
      transform: "rotate(15deg)",
      position: "absolute",
      right: "-0.5rem",
      top: "50%",
      height: "80px",
      width: "2px",
      backgroundImage: "linear-gradient(to bottom, var(--tw-gradient-stops))",
      "--tw-gradient-from": "rgb(254 240 138 / 0.5) var(--tw-gradient-from-position)",
      "--tw-gradient-stops": "var(--tw-gradient-from), var(--tw-gradient-to)",
      "--tw-gradient-to": "transparent var(--tw-gradient-to-position)",
    }}></Box>
    <Box sx={{
      transform: "rotate(15deg)",
      position: "absolute",
      top: "60px",
      left: "50%",
      height: "80px",
      width: "2px",
      backgroundImage: "linear-gradient(to bottom, var(--tw-gradient-stops))",
      "--tw-gradient-from": "rgb(254 240 138 / 0.5) var(--tw-gradient-from-position)",
      "--tw-gradient-stops": "var(--tw-gradient-from), var(--tw-gradient-to)",
      "--tw-gradient-to": "transparent var(--tw-gradient-to-position)",
    }}></Box>
  </Box>
);

export default function SignupPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnTo = safeReturnTo(searchParams?.get("redirect") || searchParams?.get("callbackUrl"));
  const { user, setUser, setToken } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (user) {
      router.push(returnTo);
    }
  }, [user, router, returnTo]);

  const form = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      password: "",
    },
  });

  const onSubmit = async (data: SignupFormValues) => {
    setIsLoading(true);
    try {
      const result = await signup({
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        password: data.password,
      });

      let userDetails = result.user;
      if (!userDetails) {
        try {
          const meResult = await getUser();
          if (meResult && meResult.user) {
            userDetails = meResult.user;
          }
        } catch (meError) {
          console.error("Failed to fetch user details after signup:", meError);
        }
      }

      if (userDetails) {
        setUser({
          ...userDetails,
          source: "db",
          userId: userDetails.userId || userDetails.id || "",
          id: userDetails.userId || userDetails.id || "",
          firstName: userDetails.firstName ?? data.firstName,
          lastName: userDetails.lastName ?? data.lastName,
          email: userDetails.email ?? data.email,
          phone: userDetails.phone ?? null,
          photoURL: userDetails.photoURL ?? null,
          role: userDetails.role ?? null,
          isAdmin: userDetails.role === "admin",
          picture: userDetails.picture ?? null,
          addresses: userDetails.addresses ?? [],
        });
      }

      if (result && result.token) {
        setToken(result.token);
      }

      toast({
        title: "Welcome to Laddu Zabardast!",
        description: "Your account has been created successfully.",
      });

      router.push(returnTo);
    } catch (error: any) {
      toast({
        title: "Signup Failed",
        description:
          error.message ||
          "Something went wrong during signup. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Box sx={[storefrontContainer, {
      [layoutMedia.md]: {
        px: "1.5rem",
        py: "5rem",
      },
      display: "flex",
      minHeight: "70vh",
      alignItems: "center",
      justifyContent: "center",
      px: "1rem",
      py: "3rem",
    }]}>
      {" "}
      <Card className="w-full max-w-md shadow-lg relative overflow-visible">
        {" "}
        <Box sx={{
          position: "absolute",
          left: "50%",
          top: "-8rem",
          zIndex: 20,
          "--tw-translate-x": "-50%",
          transform: "translate(var(--tw-translate-x), var(--tw-translate-y)) rotate(var(--tw-rotate)) skewX(var(--tw-skew-x)) skewY(var(--tw-skew-y)) scaleX(var(--tw-scale-x)) scaleY(var(--tw-scale-y))",
        }}>
          <ImpressiveLamp />
        </Box>
        <Box sx={{ position: "relative", zIndex: 10 }}>
          <CardHeader className="text-center">
            <CardTitle className="text-2xl font-bold text-gradient flex items-center justify-center gap-2">
              <UserPlus className="h-6 w-6 inline-block" /> Sign Up
            </CardTitle>
            <CardDescription>
              Create your Laddu Zabardast account
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <Form {...form}>
              <form
                onSubmit={form.handleSubmit(onSubmit)}
                className="space-y-4"
              >
                <FormField
                  control={form.control}
                  name="firstName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="flex items-center gap-1">
                        <UserPlus className="h-4 w-4" />
                        First Name
                      </FormLabel>
                      <FormControl>
                        <Input
                          placeholder="Your first name"
                          {...field}
                          disabled={isLoading}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="lastName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="flex items-center gap-1">
                        <UserPlus className="h-4 w-4" />
                        Last Name
                      </FormLabel>
                      <FormControl>
                        <Input
                          placeholder="Your last name"
                          {...field}
                          disabled={isLoading}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="flex items-center gap-1">
                        <Mail className="h-4 w-4" />
                        Email
                      </FormLabel>
                      <FormControl>
                        <Input
                          type="email"
                          placeholder="your.email@example.com"
                          {...field}
                          disabled={isLoading}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="flex items-center gap-1">
                        <Lock className="h-4 w-4" />
                        Password
                      </FormLabel>
                      <FormControl>
                        <Box sx={{ position: "relative" }}>
                          <Input
                            type={showPassword ? "text" : "password"}
                            autoComplete="new-password"
                            placeholder="Choose a password (min 6 chars)"
                            {...field}
                            disabled={isLoading}
                          />
                          <button
                            type="button"
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                            onClick={() => setShowPassword(!showPassword)}
                            tabIndex={-1}
                          >
                            {showPassword ? (
                              <EyeOff className="h-4 w-4" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </button>
                        </Box>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <SubmitButton variant="outline"
                  type="submit"
                  className="w-full h-8 px-3 py-1 rounded-full text-sm font-semibold flex flex-row items-center justify-center gap-2"
                  disabled={isLoading}
                >
                  <span className="flex items-center">
                    {isLoading ? (
                      <LoaderCircle className="mr-2 h-3 w-3 align-middle" />
                    ) : (
                      <UserPlus className="mr-2 h-3 w-3 align-middle" />
                    )}
                    <span className="align-middle">
                      {isLoading ? "Signing Up..." : "Sign Up"}
                    </span>
                  </span>
                </SubmitButton>
              </form>
            </Form>
            <GoogleSignIn from="signup" returnTo={returnTo} disabled={isLoading} />

            <Box sx={{ position: "relative", marginTop: "1rem", marginBottom: "1rem" }}></Box>
          </CardContent>

          <CardFooter className="text-center text-sm flex items-center justify-center gap-1 flex-wrap mt-2">
            <p className="text-muted-foreground flex items-center justify-center gap-1 flex-wrap">
              Already have an account?
              <Link
                href={`/login?redirect=${encodeURIComponent(returnTo)}`}
              >
                <Button className="h-7 px-3 py-1 rounded-full text-sm font-medium align-middle ml-1">
                  <MailOpen className="mr-2 h-4 w-4" />
                  Login with Email
                </Button>
              </Link>
            </p>
          </CardFooter>
        </Box>
      </Card>
    </Box>
  );
}
