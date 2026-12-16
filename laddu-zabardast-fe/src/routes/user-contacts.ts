import { apiClient } from "./apiClient";

export interface UserContact {
  id: string;
  name: string;
  email: string;
  phone: string;
}

export function getUserContacts(signal?: AbortSignal) {
  return apiClient<{ users: UserContact[] }>("/admin/user-contacts", { signal });
}
