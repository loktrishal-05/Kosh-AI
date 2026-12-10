import type { Metadata } from "next";
import { OwnerBillApproval } from "../../../components/owner/OwnerBillApproval";

export const metadata: Metadata = { title: "Approve a bill" };
export default function OwnerApprovePage() {
  return <OwnerBillApproval />;
}
