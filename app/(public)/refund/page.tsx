import { permanentRedirect } from "next/navigation";

export default function LegacyRefundRedirectPage() {
  permanentRedirect("/cancellation");
}
