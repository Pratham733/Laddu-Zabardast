import { apiClient, ApiError } from "./apiClient";

export interface UserContact {
  id: string;
  name: string;
  email: string;
  phone: string;
}

export async function getUserContacts(signal?: AbortSignal) {
  try {
    const data = await apiClient<{ users: UserContact[] }>("/admin/user-contacts", { signal });
    if (!Array.isArray(data?.users)) throw new Error("The server returned an invalid user list.");
    return data;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      throw new Error("User contacts are unavailable. Update the store API and try again.");
    }
    throw error;
  }
}
