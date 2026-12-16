import Box from "@mui/material/Box";
import { Download } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button-new";
import { EmptyState, ErrorState, LoadingState } from "@/components/store-feedback";
import { errorMessage } from "@/lib/store-display";
import { getUserContacts, type UserContact } from "@/routes/user-contacts";

export function UsersPanel() {
  const [users, setUsers] = useState<UserContact[]>();
  const [loadError, setLoadError] = useState("");
  const [downloadError, setDownloadError] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getUserContacts(controller.signal)
      .then(data => { if (!controller.signal.aborted) setUsers(data.users); })
      .catch(error => {
        if (!controller.signal.aborted) setLoadError(errorMessage(error, "Could not load users."));
      });
    return () => controller.abort();
  }, [attempt]);

  async function download() {
    if (!users?.length || downloading) return;
    setDownloading(true);
    setDownloadError("");
    try {
      const [{ userContactsWorkbook }, { saveDownload }] = await Promise.all([
        import("@/lib/user-contacts-workbook"),
        import("@/mobile/invoice"),
      ]);
      await saveDownload(userContactsWorkbook(users), "laddu-zabardast-users.xlsx");
    } catch (error) {
      setDownloadError(errorMessage(error, "Could not download the user list."));
    } finally {
      setDownloading(false);
    }
  }

  return <section aria-labelledby="admin-users-title" className="space-y-4">
    <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.75rem" }}>
      <h2 id="admin-users-title" className="text-lg font-semibold">Registered users{users && ` (${users.length})`}</h2>
      <Button type="button" variant="outline" disabled={!users?.length || downloading} onClick={() => void download()}>
        <Download aria-hidden="true" />{downloading ? "Downloading…" : "Download Excel"}
      </Button>
    </Box>
    {downloadError && <p role="alert" className="text-sm text-destructive">{downloadError}</p>}
    {loadError ? <ErrorState message={loadError} onRetry={() => { setLoadError(""); setAttempt(current => current + 1); }} />
      : !users ? <LoadingState label="Loading users…" />
      : users.length === 0 ? <EmptyState title="No registered users" description="New accounts will appear here." />
      : <Box sx={{ overflowX: "auto", borderRadius: "0.75rem", borderWidth: "1px", backgroundColor: "hsl(var(--card))" }}>
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-muted/40"><tr>
            <th scope="col" className="px-3 py-2">Name</th>
            <th scope="col" className="px-3 py-2">Email</th>
            <th scope="col" className="px-3 py-2">Mobile number</th>
          </tr></thead>
          <tbody className="divide-y">{users.map(user => <tr key={user.id}>
            <td className="break-words px-3 py-3 font-medium">{user.name || "—"}</td>
            <td className="break-all px-3 py-3">{user.email}</td>
            <td className="whitespace-nowrap px-3 py-3">{user.phone || "—"}</td>
          </tr>)}</tbody>
        </table>
      </Box>}
  </section>;
}
