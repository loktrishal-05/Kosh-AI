import type { Metadata } from "next";
import { OwnerView } from "../../components/OwnerView";
export const metadata: Metadata = { title: "Your GST status" };
export default function OwnerPage() { return <OwnerView />; }
