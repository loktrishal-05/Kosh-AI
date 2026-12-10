import type { Metadata } from "next";
import { TallySetup } from "../../../components/tally/TallySetup";

export const metadata: Metadata = { title: "Tally setup · Kosh AI" };

export default function Page() { return <TallySetup />; }
