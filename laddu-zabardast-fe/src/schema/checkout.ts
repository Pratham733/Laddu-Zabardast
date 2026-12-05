import * as z from "zod";
import { mobileNumber } from "./address";
import { gstStateCode } from "@/lib/invoice-gst";

export const ORDER_INSTRUCTIONS_LIMIT = 500;

export const checkoutSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1, "Name is required"),
  address: z.string().min(1, "Address is required"),
  phone: mobileNumber,
  city: z.string().min(1, "City is required"),
  state: z.string().trim().refine(state => !!gstStateCode(state), "Enter a valid Indian state or union territory."),
  postalCode: z.string().trim().regex(/^[1-9][0-9]{5}$/, "Enter a six-digit Indian PIN code"),
  country: z.string().min(1, "Country is required"),
  instructions: z.string().trim().refine(
    (value) => Array.from(value).length <= ORDER_INSTRUCTIONS_LIMIT,
    `Use at most ${ORDER_INSTRUCTIONS_LIMIT} characters`,
  ).optional(),
});

export type CheckoutFormValues = z.infer<typeof checkoutSchema>;

// Aliases for compatibility
export const formSchema = checkoutSchema;
export type FormSchema = CheckoutFormValues;
