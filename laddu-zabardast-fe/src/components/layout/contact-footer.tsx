import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button-new";

export const enquiryEmail = "snaptechnotrade@gmail.com";
export const enquiryPhone = "8178510740";
// Enter the store's FSSAI licence or registration number here.
const fssaiNumber = "22722926000660";

export function ContactFooter() {
  return <div className="mb-3 space-y-2">
    <Button asChild variant="outline" className="min-h-11"><Link to="/contact">Contact Laddu Zabardast</Link></Button>
    <div className="flex flex-wrap justify-center gap-x-4 gap-y-1">
      <a className="underline underline-offset-4" href={`tel:+91${enquiryPhone}`}>{enquiryPhone}</a>
      <a className="break-all underline underline-offset-4" href={`mailto:${enquiryEmail}`}>{enquiryEmail}</a>
    </div>
    {fssaiNumber && <p>FSSAI number <span className="font-medium tabular-nums text-foreground">{fssaiNumber}</span></p>}
  </div>;
}
