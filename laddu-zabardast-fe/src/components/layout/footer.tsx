import Box from "@mui/material/Box";
import { layoutMedia } from "@/constants/layout";
import { StoreContactLinks } from "./store-contact";
import Link from "next/link";

const LinkedinIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
    <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
    <rect x="2" y="9" width="4" height="12" />
    <circle cx="4" cy="4" r="2" />
  </svg>
);

const InstagramIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
    <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
  </svg>
);

export function Footer() {
  const currentYear = new Date().getFullYear();
  return (
    // Apply solid background color and adjust text color
    <footer className="border-t bg-orange-600 text-primary-foreground">
      <Box sx={{
        width: "100%",
        [layoutMedia.sm]: { maxWidth: "640px" },
        [layoutMedia.md]: {
          maxWidth: "768px",
          flexDirection: "row",
          justifyContent: "space-between",
          px: "1.5rem",
        },
        [layoutMedia.lg]: { maxWidth: "1024px" },
        [layoutMedia.xl]: { maxWidth: "1280px" },
        [layoutMedia.xxl]: { maxWidth: "1536px" },
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "1rem",
        py: "2rem",
        px: "1rem",
        fontSize: "0.875rem",
        lineHeight: "1.25rem",
      }}>
        {/* Use text-primary-foreground for better contrast on gradient */}
        <p className="text-center md:text-left text-primary-foreground/90">
          &copy; {currentYear} LADDU ZABARDAST. All rights reserved.
        </p>
        <nav className="flex gap-4 items-center">
          {/* Social Links - Use text-primary-foreground for hover on gradient */}
          <Link
            href="https://www.linkedin.com/in/laddu-zabardast-neetu-singh-a293622a7/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary-foreground/90 hover:text-primary-foreground transition-colors"
            aria-label="LinkedIn"
          >
            <LinkedinIcon className="h-5 w-5" />
          </Link>
          <Link
            href="https://www.instagram.com/laddu_zabardast/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary-foreground/90 hover:text-primary-foreground transition-colors"
            aria-label="Instagram"
          >
            <InstagramIcon className="h-5 w-5" />
          </Link>
          <StoreContactLinks />
          <span className="hidden sm:inline text-primary-foreground/70">|</span>{" "}
          {/* Separator */}
          {/* Policy Links - Use text-primary-foreground for hover on gradient */}
          <Link
            href="/privacy-policy"
            className="text-primary-foreground/90 hover:text-primary-foreground transition-colors"
          >
            Privacy Policy
          </Link>
          <Link
            href="/terms-of-service"
            className="text-primary-foreground/90 hover:text-primary-foreground transition-colors"
          >
            Terms of Service
          </Link>
        </nav>
      </Box>
    </footer>
  );
}
