import Box from "@mui/material/Box";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button-new";

export const enquiryEmail = "snaptechnotrade@gmail.com";
export const enquiryPhone = "8178510740";
// Enter the store's FSSAI licence or registration number here.
const fssaiNumber = "22722926000660";

export function ContactFooter() {
  return <Box sx={{
    marginBottom: "0.75rem",
    "& > :not([hidden]) ~ :not([hidden])": {
      marginTop: "0.5rem",
      marginBottom: "0px",
    },
  }}>
    <Button asChild variant="outline" className="min-h-11"><Link to="/contact">Contact Laddu Zabardast</Link></Button>
    <Box sx={{ display: "flex", flexWrap: "wrap", justifyContent: "center", columnGap: "1rem", rowGap: "0.25rem" }}>
      <a className="underline underline-offset-4" href={`tel:+91${enquiryPhone}`}>{enquiryPhone}</a>
      <a className="break-all underline underline-offset-4" href={`mailto:${enquiryEmail}`}>{enquiryEmail}</a>
    </Box>
    {fssaiNumber && <p>FSSAI number <span className="font-medium tabular-nums text-foreground">{fssaiNumber}</span></p>}
  </Box>;
}
