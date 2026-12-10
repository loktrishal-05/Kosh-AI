import type { Metadata } from "next";
import { Matrix } from "../components/Matrix";
import { clients } from "../lib/mock";
export const metadata: Metadata = { title: { absolute: "Clients · Kosh AI" } };
export default function Home() { return <Matrix initialClients={clients} />; }
