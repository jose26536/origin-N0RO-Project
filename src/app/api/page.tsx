import ApiPage from "../data/api/page";
import DataLayout from "../data/layout";
export { metadata } from "../data/api/page";
export const dynamic = "force-dynamic";
export default function ApiAlias() { return <DataLayout><ApiPage /></DataLayout>; }
