import type { Metadata } from "next";
import { TallyApprovals } from "../../../components/tally/TallyApprovals";

export const metadata: Metadata = { title: "Tally approvals" };

export default function Page() { return <TallyApprovals />; }
