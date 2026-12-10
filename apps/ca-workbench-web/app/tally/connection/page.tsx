import type { Metadata } from "next";
import { TallyConnection } from "../../../components/tally/TallyConnection";

export const metadata: Metadata = { title: "Tally connection · Kosh AI" };

export default function Page() { return <TallyConnection />; }
