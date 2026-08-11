"use client";

import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Gem,
  HeartHandshake,
  MessageCircle,
  Send,
  Share2,
  ShieldCheck,
} from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { Brand } from "@/app/components/Brand";
import { CustomCursor } from "@/app/components/CustomCursor";
import type { Product, StorefrontData } from "@/app/lib/types";
import { calculateProductPrice } from "@/app/lib/types";

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

export function ProductDetailClient({ product, data }: { product: Product; data: StorefrontData }) {
  const [tab, setTab] = useState<"details" | "price">("details");
  const [size, setSize] = useState("");
  const [showEnquiry, setShowEnquiry] = useState(false);
  const [status, setStatus] = useState<"idle" | "sending" | "success" | "error">("idle");
  const [toast, setToast] = useState("");
  const price = calculateProductPrice(product);
  const category = data.categories.find((item) => item.slug === product.categorySlug);
  const related = data.products.filter((item) => item.slug !== product.slug && item.categorySlug === product.categorySlug).slice(0, 3);
  const whatsapp = data.settings.whatsapp.replace(/\D/g, "");
  const fallbackImage = "/images/generated/chandi-ghar-mark.webp";
  const gallery = product.gallery.filter(Boolean);

  const options = product.categorySlug === "rings"
    ? ["12", "14", "16", "18", "20", "22"]
    : product.categorySlug === "bangles"
      ? ["2.4", "2.6", "2.8", "2.10"]
      : product.categorySlug === "kadas" ? ["S", "M", "L", "XL"] : [];

  const share = async () => {
    const payload = { title: product.name, text: `See ${product.name} at ${data.settings.brandName}`, url: window.location.href };
    try {
      if (navigator.share) await navigator.share(payload);
      else { await navigator.clipboard.writeText(window.location.href); setToast("Link copied"); }
    } catch (error) {
      if (!(error instanceof Error) || error.name !== "AbortError") setToast("Sharing is unavailable right now");
    }
  };

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    document.body.classList.toggle("modal-open", showEnquiry);
    const closeEnquiry = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowEnquiry(false);
    };
    document.addEventListener("keydown", closeEnquiry);
    return () => {
      document.body.classList.remove("modal-open");
      document.removeEventListener("keydown", closeEnquiry);
    };
  }, [showEnquiry]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setStatus("sending");
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form).entries());
    let nextStatus: "success" | "error" = "error";
    try {
      const response = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...values, type: "product", productSlug: product.slug, message: `${values.message || `Interested in ${product.name}`}${size ? ` · Size ${size}` : ""}` }),
      });
      if (!response.ok) throw new Error("Could not send enquiry");
      form.reset();
      nextStatus = "success";
    } catch {
      nextStatus = "error";
    } finally {
      setStatus(nextStatus);
    }
  };

  return (
    <div className="product-page">
      <CustomCursor />
      <header className="product-header"><Brand brandName={data.settings.brandName} city={data.settings.city} /><Link href="/#collection" className="product-back"><ArrowLeft size={16} /> Back to collection</Link></header>
      <main>
        <div className="product-breadcrumb"><Link href="/">Home</Link><span>/</span><Link href={`/#collection`}>{category?.name}</Link><span>/</span><strong>{product.name}</strong></div>
        <section className="product-detail-grid">
          <div className="product-gallery">
            {(gallery.length ? gallery : [product.imageUrl || fallbackImage]).map((image, index) => <figure key={`${image}-${index}`}><img src={image || fallbackImage} alt={index === 0 ? product.name : `${product.name} view ${index + 1}`} loading={index === 0 ? "eager" : "lazy"} decoding="async" fetchPriority={index === 0 ? "high" : "auto"} />{index === 0 && <figcaption>{product.metalPurity} · {product.stockStatus}</figcaption>}</figure>)}
          </div>
          <aside className="product-purchase">
            <p className="eyebrow">{category?.name} · {product.metalPurity}</p>
            <h1>{product.name}</h1>
            <p className="product-lede">{product.shortDescription}</p>
            <div className="product-price-line"><strong>{currency.format(price.total)}</strong><span>Price shown with current editable breakup</span></div>
            <div className="product-status"><i /><span>{product.stockStatus}</span></div>
            {options.length > 0 && <label className="size-select"><span>Select size</span><div><select value={size} onChange={(event) => setSize(event.target.value)}><option value="">Choose</option>{options.map((option) => <option key={option} value={option}>{option}</option>)}</select><ChevronDown size={17} /></div></label>}
            <div className="purchase-actions"><button className="button button-dark" type="button" onClick={() => { setStatus("idle"); setShowEnquiry(true); }}>Enquire about this piece <ArrowRight size={17} /></button><button className="icon-button" type="button" onClick={share} aria-label="Share product"><Share2 size={18} /></button></div>
            {whatsapp && <a className="product-whatsapp" href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(`Hi ${data.settings.brandName}, I’m interested in ${product.name}.`)}`} target="_blank" rel="noreferrer"><MessageCircle size={17} /> Ask on WhatsApp</a>}
            <div className="detail-tabs"><div role="tablist"><button role="tab" aria-selected={tab === "details"} className={tab === "details" ? "active" : ""} onClick={() => setTab("details")}>Product details</button><button role="tab" aria-selected={tab === "price"} className={tab === "price" ? "active" : ""} onClick={() => setTab("price")}>Price breakup</button></div>{tab === "details" ? <div className="tab-copy"><p>{product.description}</p><dl><div><dt>Purity</dt><dd>{product.metalPurity}</dd></div><div><dt>Approx. weight</dt><dd>{product.weightG} g</dd></div><div><dt>Availability</dt><dd>{product.stockStatus}</dd></div></dl></div> : <div className="price-breakup"><span>Silver ({product.weightG} g × {currency.format(product.silverRatePerG)}/g)<strong>{currency.format(price.silverValue)}</strong></span><span>Making charges<strong>{currency.format(product.makingCharge)}</strong></span>{product.discount > 0 && <span>Discount<strong>− {currency.format(product.discount)}</strong></span>}<span>Subtotal<strong>{currency.format(price.subtotal)}</strong></span><span>Tax / GST ({product.taxRate}%)<strong>{currency.format(price.tax)}</strong></span><span className="grand-total">Grand total<strong>{currency.format(price.total)}</strong></span><small>The silver rate is set by the store and is not presented as a live market quote.</small></div>}</div>
            <div className="product-mini-promises"><span><ShieldCheck /> Purity shown</span><span><Gem /> Clear breakup</span><span><HeartHandshake /> Personal help</span></div>
          </aside>
        </section>
        <section className="product-editorial-strip"><div><p className="eyebrow eyebrow-light">From {data.settings.brandName}</p><h2>Made to be worn, not stored away.</h2></div><img src="/images/generated/chandi-ghar-artisan-polishing-bangle.webp" alt="Silver bangle being polished by hand" loading="lazy" decoding="async" /></section>
        {related.length > 0 && <section className="related-products"><div><p className="eyebrow">Keep looking</p><h2>More in {category?.name}</h2></div><div>{related.map((item) => <Link href={`/product/${item.slug}`} key={item.slug}><img src={item.imageUrl || fallbackImage} alt={item.name} loading="lazy" decoding="async" /><span><strong>{item.name}</strong><small>{currency.format(calculateProductPrice(item).total)}</small></span></Link>)}</div></section>}
      </main>
      <footer className="product-footer"><Brand brandName={data.settings.brandName} city={data.settings.city} /><p>Curated by {data.settings.ownerName} · {data.settings.city}</p><Link href="/#contact">Contact the store <ArrowRight size={15} /></Link></footer>
      {showEnquiry && <div className="modal-backdrop"><button className="modal-scrim" type="button" onClick={() => setShowEnquiry(false)} aria-label="Close product enquiry" /><section className="product-enquiry-modal" role="dialog" aria-modal="true" aria-labelledby="enquiry-title"><button type="button" onClick={() => setShowEnquiry(false)} aria-label="Close"><span>Close</span> ×</button><p className="eyebrow">Product enquiry</p><h2 id="enquiry-title">Ask about {product.name}.</h2><form onSubmit={submit}><label><span>Your name</span><input name="name" required /></label><label><span>Mobile number</span><input name="phone" required inputMode="tel" /></label><label><span>Email <small>optional</small></span><input name="email" type="email" /></label><label><span>Message</span><textarea name="message" rows={3} defaultValue={`I’m interested in ${product.name}.`} /></label><button className="button button-light" type="submit" disabled={status === "sending"}>{status === "sending" ? "Sending…" : `Send to ${data.settings.brandName}`} <Send size={16} /></button>{status === "success" && <p className="form-success" role="status"><Check size={15} /> Sent. The store team has your message.</p>}{status === "error" && <p className="form-error" role="alert">Couldn’t send right now. Please try again.</p>}</form></section></div>}
      <div className={`toast ${toast ? "show" : ""}`} role="status">{toast}</div>
    </div>
  );
}
