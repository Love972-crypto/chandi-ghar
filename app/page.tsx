import { StorefrontClient } from "./components/StorefrontClient";
import { getStorefrontData } from "./lib/store-data";

export const dynamic = "force-dynamic";

export default async function Home() {
  const data = await getStorefrontData();
  return <StorefrontClient data={data} />;
}
