import { BooksResults } from "../../../components/books/BooksResults";

export const metadata = { title: "At a glance" };

export default function SummaryPage() {
  return <BooksResults title="At a glance" section="summary" />;
}
