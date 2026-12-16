import Box from "@mui/material/Box";
import Image from "next/image";
import { CreditCard, Landmark } from "lucide-react";
import { CardTitle } from "@/components/ui/card";
import { FormControl, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

export type PaymentMethod = "upi" | "cod";
const upiQrUrl = import.meta.env.VITE_UPI_QR_URL?.trim();

type CheckoutPaymentProps = {
  paymentMethod: PaymentMethod;
  setPaymentMethod: (value: PaymentMethod) => void;
  canPay: boolean;
  displayedTotal: string;
};

export function CheckoutPayment({ paymentMethod, setPaymentMethod, canPay, displayedTotal }: CheckoutPaymentProps) {
  return (
    <>
    {/* Payment Method Selection */}
    <FormItem className="space-y-2 sm:space-y-3">
      <FormLabel className="text-base">Payment Method</FormLabel>
      <FormControl>
        <RadioGroup
          onValueChange={(value: "upi" | "cod") =>
            setPaymentMethod(value)
          }
          value={paymentMethod}
          className="flex flex-col space-y-1 sm:flex-row sm:space-y-0 sm:space-x-4"
        >
          {upiQrUrl && (
            <FormItem className="flex items-center space-x-3 space-y-0">
              <FormControl>
                <RadioGroupItem value="upi" id="upi" />
              </FormControl>
              <FormLabel htmlFor="upi" className="font-normal flex items-center">
                <CreditCard className="mr-2 h-5 w-5 text-primary" />
                UPI / QR Code
              </FormLabel>
            </FormItem>
          )}
          <FormItem className="flex items-center space-x-3 space-y-0">
            <FormControl>
              <RadioGroupItem value="cod" id="cod" />
            </FormControl>
            <FormLabel
              htmlFor="cod"
              className="font-normal flex items-center"
            >
              <Landmark className="mr-2 h-5 w-5 text-green-600" />{" "}
              Cash on Delivery
            </FormLabel>
          </FormItem>
        </RadioGroup>
      </FormControl>
      <FormMessage />
    </FormItem>

    {/* QR Code Payment Section - Conditional */}
    {paymentMethod === "upi" && upiQrUrl && canPay && (
      <Box sx={{
        my: "1.5rem",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        borderRadius: "calc(var(--radius) - 2px)",
        borderWidth: "1px",
        backgroundColor: "hsl(var(--card))",
        padding: "1.5rem",
        "--tw-shadow": "0 1px 2px 0 rgb(0 0 0 / 0.05)",
        "--tw-shadow-colored": "0 1px 2px 0 var(--tw-shadow-color)",
        boxShadow: "var(--tw-ring-offset-shadow, 0 0 #0000), var(--tw-ring-shadow, 0 0 #0000), var(--tw-shadow)",
        transitionProperty: "all",
        transitionDuration: "300ms",
        transitionTimingFunction: "cubic-bezier(0.4, 0, 0.2, 1)",
        animationDuration: "300ms",
        animationTimingFunction: "cubic-bezier(0.4, 0, 0.2, 1)",
      }}>
        <CardTitle className="text-xl mb-4 text-center">
          Pay {displayedTotal} with UPI
        </CardTitle>
        <Box sx={{
          marginBottom: "1rem",
          display: "inline-block",
          borderRadius: "calc(var(--radius) - 2px)",
          borderWidth: "1px",
          backgroundColor: "hsl(var(--background))",
          padding: "0.5rem",
        }}>
          <Image
            src={upiQrUrl}
            alt="QR Code for Payment"
            width={250}
            height={250}
            className="rounded-md"
            data-ai-hint="qr code payment"
          />
        </Box>
        <p className="text-sm text-muted-foreground mt-2 text-center">
          Scan the QR code with your payment app. After paying, submit the order for payment verification.
        </p>
      </Box>
    )}
    </>
  );
}
