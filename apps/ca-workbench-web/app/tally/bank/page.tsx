import type { Metadata } from "next";
import { TallyBank } from "../../../components/tally/TallyBank";

export const metadata: Metadata = { title: "Bank statement" };

export default function Page() { return <TallyBank />; }
