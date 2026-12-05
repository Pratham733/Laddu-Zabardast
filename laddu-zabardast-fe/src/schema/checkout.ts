import * as z from "zod";
import { mobileNumber } from "./address";
import { gstStateCode } from "@/lib/invoice-gst";

export const ORDER_INSTRUCTIONS_LIMIT = 500;

export const checkoutAddressSchema = z.object({
  phone: mobileNumber,
  address: z.string().trim().min(1, "Enter your street address."),
  city: z.string().trim().min(1, "Enter your city."),
  postalCode: z.string().trim().regex(/^[1-9][0-9]{5}$/, "Enter a six-digit Indian PIN code"),
  state: z.string().trim().refine(state => !!gstStateCode(state), "Enter a valid Indian state or union territory."),
  country: z.string().trim().min(1, "Enter your country."),
});

export const checkoutSchema = checkoutAddressSchema.extend({
  name: z.string().trim().min(1, "Enter your full name."),
  email: z.string().trim().email("Enter a valid email address."),
  instructions: z.string().trim().refine(
    (value) => Array.from(value).length <= ORDER_INSTRUCTIONS_LIMIT,
    `Use at most ${ORDER_INSTRUCTIONS_LIMIT} characters`,
  ).optional(),
});

export type CheckoutFormValues = z.infer<typeof checkoutSchema>;

// Aliases for compatibility
export const formSchema = checkoutSchema;
export type FormSchema = CheckoutFormValues;
