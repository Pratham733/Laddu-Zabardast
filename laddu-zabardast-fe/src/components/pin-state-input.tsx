import { forwardRef, type ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import { pinStateOptions } from "@/lib/pin-state";

type Props = Pick<ComponentProps<typeof Input>, "id" | "name" | "disabled" | "aria-describedby" | "aria-invalid"> & {
  pin: string;
  value: string;
  readOnly?: boolean;
  onChange: (state: string) => void;
  onBlur?: () => void;
};

export const PinStateInput = forwardRef<HTMLInputElement | HTMLSelectElement, Props>(
  function PinStateInput({ pin, value, readOnly, onChange, onBlur, disabled, ...props }, ref) {
    const states = pinStateOptions(pin);
    if (states.length > 1 && !readOnly) {
      return <select {...props} ref={ref as React.Ref<HTMLSelectElement>} value={value} disabled={disabled}
        onBlur={onBlur} onChange={event => onChange(event.target.value)}
        className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm aria-[invalid=true]:border-destructive">
        <option value="">Select state for this PIN</option>
        {states.map(state => <option key={state}>{state}</option>)}
      </select>;
    }
    return <Input {...props} ref={ref as React.Ref<HTMLInputElement>} value={value} onBlur={onBlur}
      placeholder="Filled from PIN code" readOnly disabled={disabled} />;
  },
);
