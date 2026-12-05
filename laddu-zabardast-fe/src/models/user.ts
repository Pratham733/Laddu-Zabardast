export type Address = {
  id?: string;
  label?: string;
  street: string;
  city: string;
  state: string;
  country: string;
  postalCode: string;
  phone?: string;
  isDefault?: boolean;
};

export type AppUser = {
  source: 'jwt' | 'db';
  userId: string;
  id?: string;
  email: string | null;
  firstName: string;
  lastName: string;
  phone: string | null;
  photoURL: string | null;
  role: string | null;
  isAdmin: boolean;
  googleConnected?: boolean;
  passwordLogin?: boolean;
  picture: string | null;
  addresses: Address[];
  createdAt?: string;
};
