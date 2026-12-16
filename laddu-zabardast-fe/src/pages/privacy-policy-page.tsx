import Box from "@mui/material/Box";
import { layoutMedia, storefrontContainer } from "@/constants/layout";
import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

export default function PrivacyPolicyPage() {
  return (
    <Box sx={[storefrontContainer, {
      [layoutMedia.md]: {
        px: "1.5rem",
        py: "3rem",
      },
      px: "1rem",
      py: "2rem",
    }]}>
      <Card className="max-w-3xl mx-auto">
        <CardHeader>
          <h1 className="text-3xl font-bold text-gradient">Laddu Zabardast Privacy Policy</h1>
        </CardHeader>
        <CardContent className="prose dark:prose-invert max-w-none space-y-4">
          <p>
            <strong>Last updated <time dateTime="2026-12-04">4 December 2026</time></strong>
          </p>
          <p>
            This policy explains how Laddu Zabardast handles personal information in its mobile app and online storefront.
          </p>

          <h2 className="text-2xl font-semibold">Information We Collect</h2>
          <p>
            When you register or place an order, we collect information such as your name, email address,
            phone number, delivery address, order details, and selected payment method. If you sign in with Google,
            we receive your Google account identifier and basic profile details to sign you in.
            We also collect the reviews you submit. If you send an enquiry, we use the name, email address, phone number,
            and message you provide to respond. Our service logs may include technical information such as
            your IP address and browser or device details.
          </p>

          <h2 className="text-2xl font-semibold">How We Use Your Information</h2>
          <p>
            We use the information we collect to process your orders, manage your account, improve our website
            and app, communicate with you, and comply with legal obligations.
          </p>

          <h2 className="text-2xl font-semibold">Sharing Your Information</h2>
          <p>
            Our service providers help us host the service, sign you in with Google when you choose that option,
            deliver orders, and send transactional emails. We may also disclose information when needed to
            comply with the law or protect people, property, or safety.
          </p>

          <h2 className="text-2xl font-semibold">Data Retention and Account Deletion</h2>
          <p>
            We keep account information while your account is active. You can
            {" "}<Link to="/delete-account" className="underline underline-offset-4">request account and data deletion</Link>
            {" "}through store support. We may retain order and invoice records for as long as necessary
            for accounting, legal obligations, or resolving disputes.
          </p>

          <h2 className="text-2xl font-semibold">Security</h2>
          <p>
            We implement a variety of security measures to maintain the safety of your personal information.
            However, no method of transmission over the Internet or method of electronic storage is 100% secure.
          </p>

          <h2 className="text-2xl font-semibold">Changes to This Policy</h2>
          <p>
            We may update this Privacy Policy from time to time. We will notify you of any changes by posting
            the new Privacy Policy on this page. You are advised to review this Privacy Policy periodically
            for any changes.
          </p>

          <h2 className="text-2xl font-semibold">Contact Us</h2>
          <p>
            For questions, see <a href="#store-contact" className="underline">our contact details</a>.
          </p>
        </CardContent>
      </Card>
    </Box>
  );
}
