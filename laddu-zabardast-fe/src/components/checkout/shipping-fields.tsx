import Box from "@mui/material/Box";
import type { ComponentProps } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { PinStateInput } from "@/components/pin-state-input";
import { stateForAddress } from "@/lib/pin-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { layoutMedia } from "@/constants/layout";
import type { Address } from "@/models";
import type { FormSchema } from "@/schema";

type ShippingInputProps = Pick<ComponentProps<typeof Input>, "autoComplete" | "disabled" | "inputMode" | "maxLength" | "placeholder" | "readOnly" | "type"> & {
  name: Exclude<keyof FormSchema, "instructions">;
  label: string;
};

function ShippingInput({ name, label, ...inputProps }: ShippingInputProps) {
  const { control } = useFormContext<FormSchema>();
  return <FormField control={control} name={name} render={({ field }) => (
    <FormItem>
      <FormLabel>{label}</FormLabel>
      <FormControl><Input {...inputProps} {...field} /></FormControl>
      <FormMessage />
    </FormItem>
  )} />;
}

type SavedAddressSelectProps = {
  addresses: Address[];
  chosenAddress?: Address;
  selectedAddress: string;
  loading: boolean;
  disabled: boolean;
  onSelect: (id: string) => void;
};

function addressLabel(address: Address) {
  const parts = [address.label, address.street, address.city, address.postalCode];
  return parts.filter(Boolean).join(", ") + (address.isDefault ? " (Default)" : "");
}

export function SavedAddressSelect({ addresses, chosenAddress, selectedAddress, loading, disabled, onSelect }: SavedAddressSelectProps) {
  return (
    <Box sx={{
      mb: "0.75rem",
      "& > :not([hidden]) ~ :not([hidden])": { marginTop: "0.5rem", marginBottom: "0px" },
      [layoutMedia.sm]: { marginBottom: "1rem" },
    }}>
      <Label htmlFor="checkout-address" className="text-sm sm:text-base">Select Address</Label>
      <Select onValueChange={onSelect} value={selectedAddress} disabled={disabled}>
        <SelectTrigger id="checkout-address" className="select-trigger w-full">
          <SelectValue
            placeholder={loading ? "Loading addresses…" : "Choose a saved address or add new"}
            className="select-value w-full"
          >
            {chosenAddress ? addressLabel(chosenAddress) : selectedAddress === "new" ? "Add Address" : undefined}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {addresses.map(addr => addr.id && (
            <SelectItem key={addr.id} value={addr.id} className="flex items-center h-12 px-4 text-base">
              {addressLabel(addr)}
            </SelectItem>
          ))}
          <SelectItem value="new" className="h-12 pl-8 pr-4 text-base">Add address</SelectItem>
        </SelectContent>
      </Select>
    </Box>
  );
}

const fieldGrid = {
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr)",
  gap: "0.75rem",
} as const;

export function CheckoutContactFields({ processing, addressBusy }: { processing: boolean; addressBusy: boolean }) {
  return (
    <Box sx={{
      ...fieldGrid,
      [layoutMedia.sm]: { gap: "1rem" },
      [layoutMedia.md]: { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" },
    }}>
      <ShippingInput name="name" label="Full Name" placeholder="Your Name" autoComplete="name" disabled={processing} />
      <ShippingInput name="email" label="Email Address" type="email" placeholder="your.email@example.com" autoComplete="email" disabled={processing} />
      <ShippingInput name="phone" label="Mobile number" type="tel" placeholder="+919999999999" autoComplete="tel" disabled={addressBusy} />
    </Box>
  );
}

export function CheckoutAddressFields({ disabled, readOnly }: { disabled: boolean; readOnly: boolean }) {
  const fieldState = { disabled, readOnly };
  const { control, setValue, clearErrors } = useFormContext<FormSchema>();
  const pin = useWatch({ control, name: "postalCode" });
  return (
    <>
      <ShippingInput name="address" label="Street Address" placeholder="123 Sweet Lane" autoComplete="street-address" {...fieldState} />
      <Box sx={{ ...fieldGrid, [layoutMedia.sm]: { gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "1rem" } }}>
        <ShippingInput name="city" label="City" placeholder="Foodville" autoComplete="address-level2" {...fieldState} />
        <FormField control={control} name="postalCode" render={({ field }) => (
          <FormItem>
            <FormLabel>PIN code</FormLabel>
            <FormControl><Input {...field} placeholder="110001" inputMode="numeric" maxLength={6} autoComplete="postal-code"
              {...fieldState} onChange={event => {
                const value = event.target.value;
                field.onChange(value);
                setValue("state", stateForAddress(value), { shouldDirty: true });
                clearErrors("state");
              }} /></FormControl>
            <FormMessage />
          </FormItem>
        )} />
        <FormField control={control} name="state" render={({ field }) => (
          <FormItem>
            <FormLabel>State</FormLabel>
            <FormControl><PinStateInput {...field} pin={pin} {...fieldState} /></FormControl>
            <FormMessage />
          </FormItem>
        )} />
        <ShippingInput name="country" label="Country" placeholder="India" autoComplete="country-name" {...fieldState} />
      </Box>
    </>
  );
}
