import type { Metadata } from "next";
import { TallyEntry } from "../../components/tally/TallyEntry";

export const metadata: Metadata = { title: "Tally Assistant · Kosh AI" };

export default function Page() { return <TallyEntry />; }
