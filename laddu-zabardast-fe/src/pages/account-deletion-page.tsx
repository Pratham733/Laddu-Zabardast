import Box from "@mui/material/Box";
import { layoutMedia, storefrontContainer } from "@/constants/layout";
import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { useStorefront } from "@/context/storefront-context";

export default function AccountDeletionPage() {
  const { contact } = useStorefront();
  const email = contact?.email?.trim() || "spratham388@gmail.com";
  const subject = "Laddu Zabardast account deletion request";
  const body = "Please delete my Laddu Zabardast account and its associated data.\n\nAccount email: ";
  const requestLink = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  return (
    <Box sx={[storefrontContainer, {
      [layoutMedia.md]: {
        px: "1.5rem",
        py: "3rem",
      },
      px: "1rem",
      py: "2rem",
    }]}>
      <Card className="mx-auto max-w-3xl">
        <CardHeader>
          <h1 className="text-3xl font-bold">Delete your Laddu Zabardast account</h1>
        </CardHeader>
        <CardContent className="space-y-4">
          <p>You can request deletion of your account and associated data here, even if you’ve uninstalled the app.</p>
          <a href={requestLink} className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground">
            Email a deletion request
          </a>
          <p>
            You can also send your request directly to <a href={`mailto:${email}`} className="break-all underline underline-offset-4">{email}</a>.
            Include the email address you use to sign in. Keep passwords and sign-in codes private.
          </p>
          <h2 className="text-xl font-semibold">What happens after you request deletion</h2>
          <p>Store support will verify that the account belongs to you, process your request, and email you when it’s complete.</p>
          <p>
            Deletion covers your profile, sign-in details, saved addresses, cart, wishlist, and reviews.
            We may retain order and invoice records as needed for accounting, legal obligations, or resolving disputes.
          </p>
          <Link to="/privacy-policy" className="underline underline-offset-4">Read the Laddu Zabardast privacy policy</Link>
        </CardContent>
      </Card>
    </Box>
  );
}
