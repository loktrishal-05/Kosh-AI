import type { Metadata } from "next";
import { TallyApprovals } from "../../../components/tally/TallyApprovals";

export const metadata: Metadata = { title: "Tally approvals · Kosh AI" };

export default function Page() { return <TallyApprovals />; }
