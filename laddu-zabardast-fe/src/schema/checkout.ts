import { ORDER_INSTRUCTIONS_LIMIT, pinPattern } from "@/constants/delivery";
import * as z from "zod";
import { mobileNumber } from "./address";
import { pinStateOptions, stateMatchesPin } from "@/lib/pin-state";

export const checkoutAddressSchema = z.object({
  phone: mobileNumber,
  address: z.string().trim().min(1, "Enter your street address."),
  city: z.string().trim().min(1, "Enter your city."),
  postalCode: z.string().trim().regex(pinPattern, "Enter a six-digit Indian PIN code").refine(pin => pinStateOptions(pin).length !== 0, "PIN code not found."),
  state: z.string().trim(),
  country: z.string().trim().min(1, "Enter your country."),
});

export const checkoutSchema = checkoutAddressSchema.extend({
  name: z.string().trim().min(1, "Enter your full name."),
  email: z.string().trim().email("Enter a valid email address."),
  instructions: z.string().trim().refine(
    (value) => Array.from(value).length <= ORDER_INSTRUCTIONS_LIMIT,
    `Use at most ${ORDER_INSTRUCTIONS_LIMIT} characters`,
  ).optional(),
}).refine(data => !pinStateOptions(data.postalCode).length || stateMatchesPin(data.postalCode, data.state), {
  message: "Select the state for this PIN code.",
  path: ["state"],
});

export type CheckoutFormValues = z.infer<typeof checkoutSchema>;

// Aliases for compatibility
export const formSchema = checkoutSchema;
export type FormSchema = CheckoutFormValues;
