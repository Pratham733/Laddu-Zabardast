import { pinStateOptions, stateMatchesPin } from "@/lib/pin-state";
import * as z from "zod";

export const mobileNumber = z.string().trim().regex(/^\+?\d{10,15}$/, "Enter a valid mobile number.");

export const addressSchema = z.object({
  street: z.string().trim().min(5, "Street address is too short."),
  city: z.string().trim().min(2, "City name is too short."),
  state: z.string().trim().min(2, "State name is too short."),
  postalCode: z
    .string()
    .trim()
    .refine(pin => pinStateOptions(pin).length !== 0, "Enter a recognised Indian PIN code."),
  country: z.string().trim().min(2, "Country name is too short."),
  phone: mobileNumber.optional(),
  isDefault: z.boolean().optional(),
}).refine(data => stateMatchesPin(data.postalCode, data.state), {
  message: "Select the state for this PIN code.", path: ["state"],
});

export type AddressFormValues = z.infer<typeof addressSchema>;
