import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getStorefrontData } from "@/app/lib/store-data";
import { ProductDetailClient } from "./ProductDetailClient";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const data = await getStorefrontData();
  const product = data.products.find((item) => item.slug === slug);
  if (!product) return { title: "Piece not found" };
  return { title: product.name, description: product.shortDescription };
}
export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getStorefrontData();
  const product = data.products.find((item) => item.slug === slug);
  if (!product) notFound();
  return <ProductDetailClient product={product} data={data} />;
}
