import { PinStateInput } from "@/components/pin-state-input";
import { stateForAddress } from "@/lib/pin-state";
import Box from "@mui/material/Box";
import { LayoutSlot } from "@/components/ui/layout";
import { layoutMedia, storefrontContainer } from "@/constants/layout";
import { GoogleSignIn } from "@/components/google-sign-in";
import { Link, useSearchParams } from "react-router-dom";
import { type ChangeEvent } from "react";

import { useAuth, toast } from "@/hooks";
import type { Address, AppUser } from "@/types";
import { useState, useEffect } from "react";
import {
  updateProfile,
  changePassword,
} from "@/routes/auth";
import { saveAddress, deleteAddress } from "@/routes/address";
import { getProfile, getAddresses } from "@/queries";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@mui/material";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icons";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Separator } from "@/components/ui/separator";
import {
  profileSchema,
  addressSchema,
  passwordSchema,
  type PasswordFormValues,
} from "@/schema";

interface PasswordStrength {
  length: boolean;
  number: boolean;
  special: boolean;
  uppercase: boolean;
  lowercase: boolean;
}

interface AddressManagerProps {
  user: AppUser;
  token: string | null;
  setUser: (u: AppUser) => void;
}

const getProfileCompletion = (user: AppUser) => {
  let filled = 0;
  const total = 5;
  if (user?.firstName) filled++;
  if (user?.lastName) filled++;
  if (user?.email) filled++;
  if (user?.phone) filled++;
  if (user?.photoURL || user?.picture) filled++;
  return Math.round((filled / total) * 100);
};

export default function ProfilePage() {
  const [params] = useSearchParams();
  const { user, loading: authLoading, token, logout, setUser } = useAuth();
  const router = useRouter();
  const [isClient, setIsClient] = useState(false);
  const [profileDraft, setProfileDraft] = useState<{ firstName: string; lastName: string; phone: string }>();
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const data = await getProfile();
        if (data && data.user) {
          const u = data.user;
          if (!u.userId) {
            throw new Error("User ID is missing from profile response");
          }
          setUser({
            ...u,
            userId: u.userId,
            id: u.userId,
            firstName: u.firstName ?? "",
            lastName: u.lastName ?? "",
            source: "db",
          });
        }
      } catch (e) {
        console.error("Failed to fetch profile details:", e);
      }
    })();
  }, []);

  useEffect(() => {
    if (isClient && !authLoading && !user) {
      toast({
        title: "Access Denied",
        description: "Please log in to view your profile.",
        variant: "destructive",
      });
      router.push("/login?redirect=/profile");
    }
  }, [isClient, authLoading, user, router]);

  const handleCopyEmail = () => {
    if (user?.email) {
      navigator.clipboard.writeText(user.email);
      toast({
        title: "Copied!",
        description: "Email address copied to clipboard.",
      });
    }
  };

  const handleSaveProfile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || !profileDraft || isSavingProfile) return;
    const draft = {
      firstName: profileDraft.firstName.trim(),
      lastName: profileDraft.lastName.trim(),
      phone: profileDraft.phone.trim(),
    };
    const parsed = profileSchema.safeParse(draft);
    if (!draft.firstName || !draft.lastName || !parsed.success) {
      toast({ title: "Enter your name and a valid phone number (10–15 digits), or leave phone blank.", variant: "destructive" });
      return;
    }
    setIsSavingProfile(true);
    try {
      const { user: updated } = await updateProfile(draft);
      setUser({ ...user, ...updated, source: "db" });
      setProfileDraft(undefined);
      toast({ title: "Profile updated" });
    } catch (error) {
      toast({ title: error instanceof Error ? error.message : "Could not update profile", variant: "destructive" });
    } finally {
      setIsSavingProfile(false);
    }
  };

  if (!isClient || authLoading) {
    return (
      <Box sx={[storefrontContainer, {
        [layoutMedia.md]: {
          px: "1.5rem",
          py: "3rem",
        },
        px: "1rem",
        py: "2rem",
      }]}>
        <h1 className="text-3xl font-bold mb-6 text-gradient text-center">
          Loading Profile...
        </h1>
        <Box sx={{ display: "flex", flexDirection: "row", justifyContent: "center" }}>
          <Card className="w-full max-w-3xl animate-pulse">
            <CardHeader className="items-center text-center border-b pb-6">
              <LayoutSlot utilityClasses="group" sx={{
                position: "relative",
                marginBottom: "1rem",
                height: "8rem",
                width: "8rem",
                borderRadius: "9999px",
                backgroundColor: "hsl(var(--muted))",
              }}></LayoutSlot>
              <Box sx={{
                marginBottom: "0.5rem",
                height: "1.75rem",
                width: "12rem",
                borderRadius: "0.25rem",
                backgroundColor: "hsl(var(--muted))",
              }}></Box>
              <Box sx={{ height: "1.25rem", width: "16rem", borderRadius: "0.25rem", backgroundColor: "hsl(var(--muted))" }}></Box>
            </CardHeader>
            <CardContent className="p-6 space-y-6">
              <Box sx={{ height: "2.5rem", width: "100%", borderRadius: "0.25rem", backgroundColor: "hsl(var(--muted))" }}></Box>
              <Box sx={{ height: "2.5rem", width: "100%", borderRadius: "0.25rem", backgroundColor: "hsl(var(--muted))" }}></Box>
              <Box sx={{ height: "2.5rem", width: "100%", borderRadius: "0.25rem", backgroundColor: "hsl(var(--muted))" }}></Box>
            </CardContent>
          </Card>
        </Box>
      </Box>
    );
  }

  if (!user) {
    return (
      <Box sx={[storefrontContainer, {
        [layoutMedia.md]: {
          px: "1.5rem",
          py: "3rem",
        },
        px: "1rem",
        py: "2rem",
        textAlign: "center",
      }]}>
        <p>Redirecting to login...</p>
      </Box>
    );
  }

  // Always prefer firstName, fallback to email prefix
  const displayName =
    user?.firstName || (user?.email ? user.email.split("@")[0] : "");
  const tabClassName =
    "min-h-12 min-w-0 flex-col gap-1 whitespace-normal px-1 text-center text-xs sm:flex-row sm:gap-2 sm:px-3 sm:text-sm data-[state=active]:bg-gradient-to-r data-[state=active]:from-orange-400 data-[state=active]:to-yellow-200 data-[state=active]:text-orange-900 dark:data-[state=active]:from-orange-500 dark:data-[state=active]:to-yellow-400 dark:data-[state=active]:text-zinc-900";

  return (
    <Box sx={[storefrontContainer, {
      [layoutMedia.md]: {
        px: "1.5rem",
        py: "3rem",
      },
      px: "1rem",
      py: "2rem",
    }]}>
      <Box sx={{
        marginBottom: "2rem",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "space-between",
        [layoutMedia.md]: { flexDirection: "row" },
      }}>
        <h1 className="text-3xl md:text-4xl font-bold bg-gradient-to-r from-orange-500 via-yellow-400 to-orange-300 bg-clip-text text-transparent flex items-center gap-2 animate-fade-in-down drop-shadow-lg">
          <Icon
            icon="User"
            className="h-7 w-7 animate-bounce-slow text-orange-600"
          />{" "}
          Profile
        </h1>
        <Box sx={{
          marginTop: "1rem",
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          gap: "0.5rem",
          [layoutMedia.md]: { marginTop: "0px" },
        }}>
          <Button
            variant="outlined"
            onClick={() => router.push("/orders")}
            className="transition-all duration-200 hover:scale-105 hover:border-orange-400"
          >
            <Icon icon="ShoppingBag" className="mr-2 h-4 w-4" /> My Orders
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={logout}
            className="transition-all duration-200 hover:scale-105"
          >
            <Icon icon="LogOut" className="mr-2 h-4 w-4" /> Logout
          </Button>
        </Box>
      </Box>
      <Tabs defaultValue={params.get("tab") === "security" ? "security" : "profile"} className="w-full animate-fade-in">
        <TabsList aria-label="Profile sections" className="mb-6 grid h-auto w-full grid-cols-3 gap-1 rounded-xl border border-orange-200 bg-orange-50/80 shadow-sm dark:border-zinc-700 dark:bg-zinc-900">
          <TabsTrigger
            value="profile"
            className={tabClassName}
          >
            <Icon icon="User" className="h-4 w-4" /> Profile Details
          </TabsTrigger>
          <TabsTrigger
            value="addresses"
            className={tabClassName}
          >
            <Icon icon="MapPin" className="h-4 w-4" /> Addresses
          </TabsTrigger>
          <TabsTrigger
            value="security"
            className={tabClassName}
          >
            <Icon icon="ShieldCheck" className="h-4 w-4" /> Security
          </TabsTrigger>
        </TabsList>
        <TabsContent value="profile">
          <Card className="w-full max-w-2xl mx-auto shadow-xl border-0 bg-gradient-to-br from-orange-50 via-yellow-50 to-white animate-fade-in-up dark:bg-zinc-900 dark:border-zinc-700">
            <CardHeader className="flex flex-col items-center text-center border-b pb-6 bg-gradient-to-r from-orange-100 to-yellow-50 rounded-t-xl dark:bg-gradient-to-r dark:from-zinc-900 dark:to-zinc-800 dark:border-zinc-700">
              <Avatar className="w-24 h-24 border-4 border-orange-300 bg-white shadow-lg mb-2 dark:border-orange-200 dark:bg-zinc-800">
                <AvatarImage
                  src={user?.photoURL || user?.picture || undefined}
                  alt={displayName || "User"}
                />
                <AvatarFallback className="text-3xl bg-orange-100 text-orange-600 dark:bg-zinc-800 dark:text-zinc-100">
                  {displayName.charAt(0).toUpperCase() || <Icon icon="User" />}
                </AvatarFallback>
              </Avatar>
              <CardTitle className="text-2xl flex items-center gap-2 justify-center text-orange-700 font-bold dark:text-yellow-300">
                <Icon
                  icon="User"
                  className="h-5 w-5 text-orange-400 dark:text-yellow-400"
                />{" "}
                Profile Details
              </CardTitle>
              <CardDescription className="text-orange-600 dark:text-zinc-300 mt-1 font-medium">
                Your account information is shown below.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-8 dark:bg-zinc-900">
              <form onSubmit={handleSaveProfile}>
                <Box sx={{
                  display: "grid",
                  gridTemplateColumns: "repeat(1, minmax(0, 1fr))",
                  gap: "1.5rem",
                  [layoutMedia.md]: { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" },
                }}>
                  <Box>
                    <Label htmlFor="profile-firstName" className="text-orange-700 font-semibold">
                      First Name
                    </Label>
                    {profileDraft ? (
                      <Input id="profile-firstName" className="mt-1" required disabled={isSavingProfile}
                        value={profileDraft.firstName} onChange={(event) => setProfileDraft({ ...profileDraft, firstName: event.target.value })} />
                    ) : (
                    <Box sx={{
                      marginTop: "0.25rem",
                      borderRadius: "0.25rem",
                      borderWidth: "1px",
                      backgroundColor: "rgb(255 247 237)",
                      px: "0.75rem",
                      py: "0.5rem",
                      color: "rgb(124 45 18)",
                      "--tw-shadow": "0 1px 2px 0 rgb(0 0 0 / 0.05)",
                      "--tw-shadow-colored": "0 1px 2px 0 var(--tw-shadow-color)",
                      boxShadow: "var(--tw-ring-offset-shadow, 0 0 #0000), var(--tw-ring-shadow, 0 0 #0000), var(--tw-shadow)",
                      "&:is(.dark *)": {
                        borderColor: "rgb(63 63 70)",
                        backgroundColor: "rgb(39 39 42)",
                        color: "rgb(244 244 245)",
                      },
                    }}>
                      {user?.firstName ?? "—"}
                    </Box>
                    )}
                  </Box>
                  <Box>
                    <Label htmlFor="profile-lastName" className="text-orange-700 font-semibold">
                      Last Name
                    </Label>
                    {profileDraft ? (
                      <Input id="profile-lastName" className="mt-1" required disabled={isSavingProfile}
                        value={profileDraft.lastName} onChange={(event) => setProfileDraft({ ...profileDraft, lastName: event.target.value })} />
                    ) : (
                    <Box sx={{
                      marginTop: "0.25rem",
                      borderRadius: "0.25rem",
                      borderWidth: "1px",
                      backgroundColor: "rgb(255 247 237)",
                      px: "0.75rem",
                      py: "0.5rem",
                      color: "rgb(124 45 18)",
                      "--tw-shadow": "0 1px 2px 0 rgb(0 0 0 / 0.05)",
                      "--tw-shadow-colored": "0 1px 2px 0 var(--tw-shadow-color)",
                      boxShadow: "var(--tw-ring-offset-shadow, 0 0 #0000), var(--tw-ring-shadow, 0 0 #0000), var(--tw-shadow)",
                      "&:is(.dark *)": {
                        borderColor: "rgb(63 63 70)",
                        backgroundColor: "rgb(39 39 42)",
                        color: "rgb(244 244 245)",
                      },
                    }}>
                      {user?.lastName ?? "—"}
                    </Box>
                    )}
                  </Box>
                  <Box>
                    <Label className="text-orange-700 font-semibold">Email</Label>
                    <Box sx={{
                      marginTop: "0.25rem",
                      display: "flex",
                      alignItems: "center",
                      gap: "0.5rem",
                      borderRadius: "0.25rem",
                      borderWidth: "1px",
                      backgroundColor: "rgb(255 247 237)",
                      px: "0.75rem",
                      py: "0.5rem",
                      color: "rgb(124 45 18)",
                      "--tw-shadow": "0 1px 2px 0 rgb(0 0 0 / 0.05)",
                      "--tw-shadow-colored": "0 1px 2px 0 var(--tw-shadow-color)",
                      boxShadow: "var(--tw-ring-offset-shadow, 0 0 #0000), var(--tw-ring-shadow, 0 0 #0000), var(--tw-shadow)",
                      "&:is(.dark *)": {
                        borderColor: "rgb(63 63 70)",
                        backgroundColor: "rgb(39 39 42)",
                        color: "rgb(244 244 245)",
                      },
                    }}>
                      {user?.email || "-"}
                      <Button
                        variant="text"
                        size="small"
                        className="ml-1 hover:bg-orange-100 dark:hover:bg-zinc-700"
                        onClick={handleCopyEmail}
                        title="Copy Email"
                      >
                        <Icon icon="Copy" className="h-4 w-4 text-orange-400" />
                      </Button>
                    </Box>
                  </Box>
                  <Box>
                    <Label htmlFor="profile-phone" className="text-orange-700 font-semibold">
                      Phone Number
                    </Label>
                    {profileDraft ? (
                      <Input id="profile-phone" type="tel" className="mt-1" disabled={isSavingProfile}
                        value={profileDraft.phone} onChange={(event) => setProfileDraft({ ...profileDraft, phone: event.target.value })} />
                    ) : (
                      <Box sx={{
                        marginTop: "0.25rem",
                        borderRadius: "0.25rem",
                        borderWidth: "1px",
                        backgroundColor: "rgb(255 247 237)",
                        px: "0.75rem",
                        py: "0.5rem",
                        color: "rgb(124 45 18)",
                        "--tw-shadow": "0 1px 2px 0 rgb(0 0 0 / 0.05)",
                        "--tw-shadow-colored": "0 1px 2px 0 var(--tw-shadow-color)",
                        boxShadow: "var(--tw-ring-offset-shadow, 0 0 #0000), var(--tw-ring-shadow, 0 0 #0000), var(--tw-shadow)",
                        "&:is(.dark *)": {
                          borderColor: "rgb(63 63 70)",
                          backgroundColor: "rgb(39 39 42)",
                          color: "rgb(244 244 245)",
                        },
                      }}>
                        {user.phone || "—"}
                      </Box>
                    )}
                  </Box>
                </Box>
                <Box sx={{ marginTop: "1rem", display: "flex", flexDirection: "row", justifyContent: "flex-end", gap: "0.5rem" }}>
                  {profileDraft ? (
                    <>
                      <Button type="button" variant="outlined" disabled={isSavingProfile} onClick={() => setProfileDraft(undefined)}>Cancel</Button>
                      <Button type="submit" variant="contained" disabled={isSavingProfile}>Save profile</Button>
                    </>
                  ) : (
                    <Button type="button" variant="outlined" onClick={() => setProfileDraft({
                      firstName: user.firstName, lastName: user.lastName, phone: user.phone ?? "",
                    })}>Edit profile</Button>
                  )}
                </Box>
              </form>
              {user.createdAt && (
                <Box sx={{
                  marginTop: "2rem",
                  display: "flex",
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "0.5rem",
                }}>
                  <Icon icon="Calendar" className="h-4 w-4 text-orange-400" />
                  <span className="text-xs text-orange-500">
                    Joined:{" "}
                    {new Date(user.createdAt).toLocaleDateString()}
                  </span>
                </Box>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="addresses">
          <AddressManager user={user} token={token} setUser={setUser} />
        </TabsContent>
        <TabsContent value="security">
          <Box sx={{
            mx: "auto",
            marginBottom: "1rem",
            maxWidth: "28rem",
            borderRadius: "0.75rem",
            borderWidth: "1px",
            backgroundColor: "hsl(var(--card))",
            padding: "1rem",
          }}>
            <h2 className="mb-3 font-semibold">Sign-in methods</h2>
            <GoogleSignIn from="profile" returnTo="/profile?tab=security" connected={user.googleConnected} />
            {user.passwordLogin === false && <p className="mt-2 text-sm text-muted-foreground">This account signs in with Google.</p>}
          </Box>
          {user.passwordLogin !== false && <PasswordManager />}
        </TabsContent>
      </Tabs>
      <section className="mx-auto mt-6 max-w-md rounded-xl border bg-card p-4">
        <h2 className="font-semibold">Account deletion</h2>
        <p className="mt-2 text-sm text-muted-foreground">Request deletion of your Laddu Zabardast account and its associated data.</p>
        <Link to="/delete-account" className="mt-2 inline-flex min-h-11 items-center font-medium text-destructive underline underline-offset-4">
          Request account deletion
        </Link>
      </section>
    </Box>
  );
}

function AddressManager({
  user,
  token,
  setUser,
}: AddressManagerProps) {
  const addresses = user.addresses ?? [];
  const [form, setForm] = useState<Address>({
    street: "",
    city: "",
    state: "",
    postalCode: "",
    country: "India",
    isDefault: false,
  });
  const [loading, setLoading] = useState(false);

  const handleEdit = (address: Address) => setForm({ ...address, state: stateForAddress(address.postalCode, address.state) });
  const handleCancel = () => {
    setForm({
      street: "",
      city: "",
      state: "",
      postalCode: "",
      country: "India",
      isDefault: false,
    });
  };
  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setForm(current => name === "postalCode"
      ? { ...current, postalCode: value, state: stateForAddress(value) }
      : { ...current, [name]: value });
  };
  const handleSave = async () => {
    const result = addressSchema.safeParse(form);
    if (!result.success) {
      toast({ title: result.error.issues[0]?.message ?? "Enter a complete address", variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      const response = await saveAddress({ ...form, ...result.data }, token ?? undefined);
      setUser({ ...user, addresses: response.addresses });
      handleCancel();
      toast({ title: "Address saved!" });
    } catch (error) {
      toast({ title: error instanceof Error ? error.message : "Failed to save address", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (addressId: string) => {
    setLoading(true);
    try {
      await deleteAddress(addressId, token ?? undefined);
      const { addresses } = await getAddresses(token ?? undefined);
      setUser({ ...user, addresses });
      if (form.id === addressId) handleCancel();
      toast({ title: "Address deleted!" });
    } catch (error) {
      toast({ title: error instanceof Error ? error.message : "Failed to delete address", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      <h2 className="text-lg font-bold text-orange-700">Your Addresses</h2>
      {addresses.length === 0 && <p className="text-sm text-muted-foreground">No saved addresses yet.</p>}
      {addresses.length > 0 && (
        <ul className="grid gap-3">
          {addresses.map((addr) => (
            <li key={addr.id ?? [addr.street, addr.city, addr.postalCode].join(",")}>
              <Card>
                <CardContent className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 p-4">
                  <Box sx={{
                    minWidth: "0px",
                    "& > :not([hidden]) ~ :not([hidden])": {
                      marginTop: "0.25rem",
                      marginBottom: "0px",
                    },
                  }}>
                    <Box sx={{ overflowWrap: "break-word", fontWeight: 600 }}>
                      {addr.street}, {addr.city}, {addr.state}, {addr.country} -{" "}
                      {addr.postalCode}
                    </Box>
                    {addr.isDefault && <Badge variant="default">Default</Badge>}
                  </Box>
                  <Box sx={{
                    display: "flex",
                    flexShrink: 0,
                    flexDirection: "row",
                    flexWrap: "wrap",
                    alignItems: "center",
                    gap: "0.5rem",
                  }}>
                    <Button
                      size="small"
                      variant="outlined"
                      disabled={loading || !addr.id}
                      onClick={() => handleEdit(addr)}
                    >
                      Edit
                    </Button>
                    <Button
                      size="small"
                      variant="contained"
                      color="error"
                      disabled={loading || !addr.id}
                      onClick={() => { if (addr.id) void handleDelete(addr.id); }}
                    >
                      Delete
                    </Button>
                  </Box>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <Box sx={{
        "& > :not([hidden]) ~ :not([hidden])": {
          marginTop: "1rem",
          marginBottom: "0px",
        },
        borderTopWidth: "1px",
        paddingTop: "1rem",
      }}>
        <h3 className="font-semibold">
          {!form.id ? "Add New Address" : "Edit Address"}
        </h3>
        <Box sx={{
          display: "grid",
          gridTemplateColumns: "repeat(1, minmax(0, 1fr))",
          gap: "0.75rem",
          [layoutMedia.md]: { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" },
        }}>
          <Input
            className="md:col-span-2"
            name="street"
            placeholder="Street"
            value={form.street}
            onChange={handleChange}
          />
          <Input
            name="city"
            placeholder="City"
            value={form.city}
            onChange={handleChange}
          />
          <Input name="postalCode" placeholder="PIN code" aria-label="PIN code"
            value={form.postalCode} inputMode="numeric" maxLength={6} onChange={handleChange} />
          <PinStateInput name="state" aria-label="State" value={form.state} pin={form.postalCode}
            onChange={state => setForm(current => ({ ...current, state }))} />
          <Input
            name="country"
            placeholder="Country"
            value={form.country}
            onChange={handleChange}
          />
        </Box>
        <Label className="flex items-center gap-2">
          <input type="checkbox" checked={Boolean(form.isDefault)} disabled={loading}
            onChange={(event) => setForm({ ...form, isDefault: event.target.checked })} />
          Default address
        </Label>
        <Box sx={{ display: "flex", flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: "0.5rem" }}>
          <Button variant="contained" onClick={handleSave} disabled={loading}>
            {!form.id ? "Add Address" : "Save Changes"}
          </Button>
          {form.id && (
            <Button variant="outlined" onClick={handleCancel}>
              Cancel
            </Button>
          )}
        </Box>
      </Box>
    </Box>
  );
}

function PasswordManager() {
  const [form, setForm] = useState<PasswordFormValues>({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [loading, setLoading] = useState(false);
  const [passwordStrength, setPasswordStrength] = useState({
    length: false,
    number: false,
    special: false,
    uppercase: false,
    lowercase: false,
  });

  const validatePassword = (password: string) => {
    setPasswordStrength({
      length: password.length >= 8,
      number: /[0-9]/.test(password),
      special: /[!@#$%^&*(),.?":{}|<>]/.test(password),
      uppercase: /[A-Z]/.test(password),
      lowercase: /[a-z]/.test(password),
    });
  };

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (name === "newPassword") {
      validatePassword(value);
    }
  };

  const isFormValid = () => {
    return (
      form.currentPassword &&
      form.newPassword &&
      form.confirmPassword &&
      form.newPassword === form.confirmPassword &&
      form.newPassword.length >= 8 &&
      Object.values(passwordStrength).some((v) => v)
    );
  };

  const handleSave = async () => {
    if (!isFormValid()) return;

    setLoading(true);
    try {
      await changePassword({
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
      });

      toast({
        title: "Success!",
        description: "Your password has been updated successfully.",
        variant: "default",
      });
      setForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      setPasswordStrength({
        length: false,
        number: false,
        special: false,
        uppercase: false,
        lowercase: false,
      });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to update password",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const strengthColor = (isValid: boolean) =>
    isValid ? "text-green-500" : "text-muted-foreground";

  return (
    <Box sx={{
      mx: "auto",
      display: "flex",
      maxWidth: "28rem",
      flexDirection: "column",
      "& > :not([hidden]) ~ :not([hidden])": {
        marginTop: "1.5rem",
        marginBottom: "0px",
      },
    }}>
      <Box sx={{
        borderRadius: "var(--radius)",
        borderWidth: "1px",
        backgroundColor: "hsl(var(--card))",
        padding: "1.5rem",
      }}>
        <h2 className="text-xl font-semibold text-gradient mb-4">
          Change Password
        </h2>

        <Box sx={{
          display: "flex",
          flexDirection: "column",
          "& > :not([hidden]) ~ :not([hidden])": {
            marginTop: "1rem",
            marginBottom: "0px",
          },
        }}>
          <Box>
            <label className="text-sm font-medium mb-1 block">
              Current Password
            </label>
            <Input
              name="currentPassword"
              type="password"
              placeholder="Enter current password"
              value={form.currentPassword}
              onChange={handleChange}
              className="w-full"
            />
          </Box>

          <Box>
            <label className="text-sm font-medium mb-1 block">
              New Password
            </label>
            <Input
              name="newPassword"
              type="password"
              placeholder="Enter new password"
              value={form.newPassword}
              onChange={handleChange}
              className="w-full"
            />
          </Box>

          <Box>
            <label className="text-sm font-medium mb-1 block">
              Confirm New Password
            </label>
            <Input
              name="confirmPassword"
              type="password"
              placeholder="Confirm new password"
              value={form.confirmPassword}
              onChange={handleChange}
              className="w-full"
            />
            {form.newPassword &&
              form.confirmPassword &&
              form.newPassword !== form.confirmPassword && (
                <p className="text-sm text-red-500 mt-1">
                  Passwords do not match
                </p>
              )}
          </Box>

          <Box sx={{
            marginTop: "1rem",
            borderRadius: "var(--radius)",
            backgroundColor: "hsl(var(--muted) / 0.5)",
            padding: "1rem",
          }}>
            <h3 className="text-sm font-medium mb-2">Password Requirements:</h3>
            <ul className="space-y-2 text-sm">
              <li className={strengthColor(passwordStrength.length)}>
                ✓ At least 8 characters long
              </li>
              <li className={strengthColor(passwordStrength.uppercase)}>
                ✓ Contains uppercase letter
              </li>
              <li className={strengthColor(passwordStrength.lowercase)}>
                ✓ Contains lowercase letter
              </li>
              <li className={strengthColor(passwordStrength.number)}>
                ✓ Contains number
              </li>
              <li className={strengthColor(passwordStrength.special)}>
                ✓ Contains special character
              </li>
            </ul>
          </Box>

          <Button
            onClick={handleSave}
            disabled={loading || !isFormValid()}
            className="w-full"
            variant="contained"
          >
            {loading ? (
              <>
                <span className="animate-spin mr-2">⟳</span>
                Updating...
              </>
            ) : (
              "Update Password"
            )}
          </Button>
        </Box>
      </Box>
    </Box>
  );
}

// End of file
