import directory from "../../../laddu-zabardast-be/src/delivery/pin-states.json";
import { pinPattern } from "../constants/delivery";
import { gstStateCode, gstStateName } from "./invoice-gst";

export function pinStateOptions(pin: string): string[] {
  const clean = pin.trim();
  if (!pinPattern.test(clean)) return [];
  const codes = (directory as Record<string, string>)[clean];
  return codes?.split(" ").map(gstStateName) ?? [];
}

export function stateMatchesPin(pin: string, state: string): boolean {
  const code = gstStateCode(state);
  return !!code && pinStateOptions(pin).some(name => gstStateCode(name) === code);
}

export function stateForAddress(pin: string, state = ""): string {
  const options = pinStateOptions(pin);
  if (options.length === 1) return options[0];
  const code = gstStateCode(state);
  return options.find(name => gstStateCode(name) === code) ?? "";
}
