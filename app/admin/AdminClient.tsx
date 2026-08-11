"use client";

import Link from "next/link";
import {
  BarChart3,
  Check,
  ChevronRight,
  CircleUserRound,
  Eye,
  ImagePlus,
  Inbox,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  Menu,
  PackageOpen,
  Plus,
  Save,
  Settings2,
  Sparkles,
  Store,
  Tags,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { KittySettings, SiteSettings, StorefrontData } from "@/app/lib/types";
import { Brand } from "@/app/components/Brand";

type Access = {
  authenticated: boolean;
  claimed?: boolean;
  configured?: boolean;
  authorized: boolean;
  email: string;
  local: boolean;
};

type RawCategory = {
  id: number;
  slug: string;
  name: string;
  description: string;
  image_url: string;
  sort_order: number;
  active: number;
};

type RawProduct = {
  id: number;
  slug: string;
  name: string;
  category_slug: string;
  short_description: string;
  description: string;
  image_url: string;
  gallery: string;
  metal_purity: string;
  weight_g: number;
  silver_rate_per_g: number;
  making_charge: number;
  discount: number;
  tax_rate: number;
  featured: number;
  visible: number;
  stock_status: string;
  updated_at: string;
};

type RawEnquiry = {
  id: number;
  name: string;
  email: string;
  phone: string;
  message: string;
  type: string;
  product_slug: string;
  kitty_amount: number | null;
  status: "new" | "read" | "resolved";
  created_at: string;
};

type VisitDay = { day: string; count: number };
type ApiResult = { error?: string; url?: string; warning?: string };

type AdminData = {
  publicData: StorefrontData;
  categories: RawCategory[];
  products: RawProduct[];
  enquiries: RawEnquiry[];
  visits: VisitDay[];
};

type Tab = "overview" | "store" | "products" | "categories" | "kitty" | "messages";

type ProductDraft = {
  id?: number;
  name: string;
  slug: string;
  categorySlug: string;
  shortDescription: string;
  description: string;
  imageUrl: string;
  gallery: string[];
  metalPurity: string;
  weightG: number;
  silverRatePerG: number;
  makingCharge: number;
  discount: number;
  taxRate: number;
  featured: boolean;
  visible: boolean;
  stockStatus: string;
};

const emptyProduct: ProductDraft = {
  name: "",
  slug: "",
  categorySlug: "",
  shortDescription: "",
  description: "",
  imageUrl: "",
  gallery: [],
  metalPurity: "925 Silver",
  weightG: 0,
  silverRatePerG: 118,
  makingCharge: 0,
  discount: 0,
  taxRate: 3,
  featured: false,
  visible: false,
  stockStatus: "In store",
};

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const UPLOAD_TARGET_BYTES = 3_800_000;
const UPLOAD_MAX_DIMENSION = 2400;
const acceptedImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

function canvasToBlob(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
}

async function prepareProductImage(file: File) {
  if (!acceptedImageTypes.has(file.type)) throw new Error("Use a JPG, PNG or WebP image.");

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    if (file.size < UPLOAD_TARGET_BYTES) return file;
    throw new Error("This image could not be prepared. Try a different JPG, PNG or WebP file.");
  }

  try {
    const largestSide = Math.max(bitmap.width, bitmap.height);
    if (file.size < UPLOAD_TARGET_BYTES && largestSide <= UPLOAD_MAX_DIMENSION) return file;

    const initialScale = Math.min(1, UPLOAD_MAX_DIMENSION / largestSide);
    let width = Math.max(1, Math.round(bitmap.width * initialScale));
    let height = Math.max(1, Math.round(bitmap.height * initialScale));
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { alpha: true });
    if (!context) throw new Error("Image preparation is unavailable in this browser.");

    for (let resizeAttempt = 0; resizeAttempt < 4; resizeAttempt += 1) {
      canvas.width = width;
      canvas.height = height;
      context.clearRect(0, 0, width, height);
      context.drawImage(bitmap, 0, 0, width, height);

      for (const quality of [0.86, 0.78, 0.68, 0.58, 0.48]) {
        const blob = await canvasToBlob(canvas, quality);
        if (blob && blob.size < UPLOAD_TARGET_BYTES) {
          const stem = file.name.replace(/\.[^.]+$/, "") || "product-photo";
          return new File([blob], `${stem}.webp`, { type: "image/webp", lastModified: Date.now() });
        }
      }

      width = Math.max(1, Math.round(width * 0.82));
      height = Math.max(1, Math.round(height * 0.82));
    }
  } finally {
    bitmap.close();
  }

  throw new Error("The image is still too large. Choose a smaller photo and try again.");
}

function productToDraft(product: RawProduct): ProductDraft {
  let gallery: string[] = [];
  try { gallery = JSON.parse(product.gallery) as string[]; } catch { gallery = product.image_url ? [product.image_url] : []; }
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    categorySlug: product.category_slug,
    shortDescription: product.short_description,
    description: product.description,
    imageUrl: product.image_url,
    gallery,
    metalPurity: product.metal_purity,
    weightG: Number(product.weight_g),
    silverRatePerG: Number(product.silver_rate_per_g),
    makingCharge: Number(product.making_charge),
    discount: Number(product.discount),
    taxRate: Number(product.tax_rate),
    featured: Boolean(product.featured),
    visible: Boolean(product.visible),
    stockStatus: product.stock_status,
  };
}

export function AdminClient() {
  const [access, setAccess] = useState<Access | null>(null);
  const [data, setData] = useState<AdminData | null>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [navOpen, setNavOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [settingsDraft, setSettingsDraft] = useState<SiteSettings | null>(null);
  const [kittyDraft, setKittyDraft] = useState<KittySettings | null>(null);
  const [productDraft, setProductDraft] = useState<ProductDraft | null>(null);
  const [uploading, setUploading] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState("");
  const productEditorVersion = useRef(0);
  const uploadInFlight = useRef(false);

  const openProductEditor = useCallback((draft: ProductDraft | null) => {
    if (uploadInFlight.current) {
      setError("Please wait for the current image upload to finish.");
      return;
    }
    productEditorVersion.current += 1;
    setProductDraft(draft);
  }, []);

  const loadData = useCallback(async () => {
    const response = await fetch("/api/admin/data", { cache: "no-store" });
    if (!response.ok) {
      const failure = (await response.json()) as ApiResult;
      throw new Error(failure.error ?? "Could not load admin data.");
    }
    const next = (await response.json()) as AdminData;
    setData(next);
    setSettingsDraft(next.publicData.settings);
    setKittyDraft(next.publicData.kitty);
  }, []);

  const checkAccess = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/status", { cache: "no-store" });
      const status = (await response.json()) as Access & ApiResult;
      if (!response.ok) throw new Error(status.error ?? "Admin access is unavailable.");
      setAccess(status);
      if (status.authorized) await loadData();
      else {
        setData(null);
        setSettingsDraft(null);
        setKittyDraft(null);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Admin is unavailable.");
    } finally {
      setLoading(false);
    }
  }, [loadData]);

  const submitLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthSubmitting(true);
    setAuthError("");
    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const result = (await response.json()) as ApiResult;
      if (!response.ok) throw new Error(result.error ?? "Sign in failed.");
      setLoginPassword("");
      await checkAccess();
    } catch (cause) {
      setAuthError(cause instanceof Error ? cause.message : "Sign in failed.");
    } finally {
      setAuthSubmitting(false);
    }
  };

  const logout = async () => {
    setAuthSubmitting(true);
    setError("");
    try {
      const response = await fetch("/api/admin/logout", { method: "POST" });
      if (!response.ok) {
        const result = (await response.json()) as ApiResult;
        throw new Error(result.error ?? "Sign out failed.");
      }
      setData(null);
      setSettingsDraft(null);
      setKittyDraft(null);
      setAccess(null);
      await checkAccess();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign out failed.");
    } finally {
      setAuthSubmitting(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => void checkAccess(), 0);
    return () => window.clearTimeout(timer);
  }, [checkAccess]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 2600);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const mutate = async (resource: string, action: string, payload: Record<string, unknown>, refresh = true) => {
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/admin/data", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ resource, action, payload }),
      });
      const result = (await response.json()) as ApiResult;
      if (!response.ok) throw new Error(result.error ?? "The change could not be saved.");
      if (refresh) await loadData();
      setNotice(result.warning ?? "Changes published");
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The change could not be saved.");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const uploadImage = async (file: File) => {
    if (!productDraft) {
      setError("Open a product before uploading its photo.");
      return;
    }
    if (uploadInFlight.current) {
      setError("Please wait for the current image upload to finish.");
      return;
    }

    const targetVersion = productEditorVersion.current;
    uploadInFlight.current = true;
    setUploading(true);
    setError("");
    try {
      const preparedFile = await prepareProductImage(file);
      const form = new FormData();
      form.append("file", preparedFile);
      form.append("altText", productDraft.name || `${settingsDraft?.brandName || "Chandi Ghar"} silver jewellery`);
      const response = await fetch("/api/admin/upload", { method: "POST", body: form });
      const result = (await response.json()) as ApiResult;
      if (!response.ok) throw new Error(result.error ?? "Upload failed.");
      if (!result.url) throw new Error("Upload returned no image URL.");
      if (productEditorVersion.current !== targetVersion) {
        setError("The image uploaded, but the selected product changed. Reopen the product and upload it again.");
        return;
      }
      const uploadedUrl = result.url;
      setProductDraft((current) => current ? { ...current, imageUrl: uploadedUrl, gallery: [...new Set([uploadedUrl, ...current.gallery])] } : current);
      setNotice("Image uploaded");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Upload failed.");
    } finally {
      uploadInFlight.current = false;
      setUploading(false);
    }
  };

  const productPrice = useMemo(() => {
    if (!productDraft) return { silver: 0, subtotal: 0, tax: 0, total: 0 };
    const silver = Math.round(productDraft.weightG * productDraft.silverRatePerG);
    const subtotal = Math.max(0, silver + productDraft.makingCharge - productDraft.discount);
    const tax = Math.round(subtotal * productDraft.taxRate / 100);
    return { silver, subtotal, tax, total: subtotal + tax };
  }, [productDraft]);

  if (loading) {
    return <div className="admin-loading"><img src="/images/generated/chandi-ghar-mark.jpg" alt="" decoding="async" /><LoaderCircle className="spin" /><p>Opening Chandi Ghar Admin…</p></div>;
  }

  const adminConfigured = access?.configured ?? access?.claimed ?? false;

  if (access && !adminConfigured) {
    return (
      <main className="admin-gate">
        <img src="/images/generated/chandi-ghar-mark.jpg" alt="Chandi Ghar" decoding="async" />
        <p className="admin-kicker">Owner access</p>
        <h1>Admin access is not configured.</h1>
        <p>Finish the secure owner-login settings in the deployment before opening the store editor.</p>
        {error && <p className="admin-error" role="alert">{error}</p>}
      </main>
    );
  }

  if (!access?.authenticated) {
    return (
      <main className="admin-gate admin-login-gate">
        <img src="/images/generated/chandi-ghar-mark.jpg" alt="Chandi Ghar" decoding="async" />
        <p className="admin-kicker">Secure store editor</p>
        <h1>Welcome back.</h1>
        <p>Sign in with the owner email and password to manage products, pricing and enquiries.</p>
        <form className="admin-login-form" onSubmit={submitLogin}>
          <label><span>Owner email</span><input type="email" value={loginEmail} onChange={(event) => setLoginEmail(event.target.value)} autoComplete="username" required /></label>
          <label><span>Password</span><input type="password" value={loginPassword} onChange={(event) => setLoginPassword(event.target.value)} autoComplete="current-password" required /></label>
          {authError && <p className="admin-error" role="alert">{authError}</p>}
          {error && <p className="admin-error" role="alert">{error}</p>}
          <button className="button button-dark" type="submit" disabled={authSubmitting}>{authSubmitting ? <LoaderCircle className="spin" size={17} /> : null}{authSubmitting ? "Signing in…" : "Sign in"} {!authSubmitting && <ChevronRight size={17} />}</button>
        </form>
        <small className="admin-login-note">Owner access only · Protected with a secure session</small>
      </main>
    );
  }

  if (!access.authorized) {
    return (
      <main className="admin-gate">
        <img src="/images/generated/chandi-ghar-mark.jpg" alt="Chandi Ghar" decoding="async" />
        <p className="admin-kicker">Owner access</p>
        <h1>This account is not authorized.</h1>
        <p>The signed-in account {access.email} is not on this store’s owner allowlist.</p>
        {error && <p className="admin-error" role="alert">{error}</p>}
        <button className="button button-dark" type="button" onClick={() => void logout()} disabled={authSubmitting}>{authSubmitting ? "Signing out…" : "Sign out"}</button>
      </main>
    );
  }

  if (!data || !settingsDraft || !kittyDraft) return <main className="admin-gate"><h1>Admin data is unavailable.</h1><button onClick={checkAccess}>Try again</button></main>;

  const newMessages = data.enquiries.filter((item) => item.status === "new").length;
  const totalVisits = data.visits.reduce((total, item) => total + Number(item.count), 0);
  const activeProducts = data.products.filter((item) => item.visible).length;
  const adminDate = new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Asia/Kolkata",
  }).format(new Date());

  const navItems: { id: Tab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: "overview", label: "Overview", icon: <LayoutDashboard size={18} /> },
    { id: "store", label: "Store details", icon: <Store size={18} /> },
    { id: "products", label: "Products", icon: <PackageOpen size={18} /> },
    { id: "categories", label: "Categories", icon: <Tags size={18} /> },
    { id: "kitty", label: "Kitty plan", icon: <Sparkles size={18} /> },
    { id: "messages", label: "Messages", icon: <Inbox size={18} />, badge: newMessages },
  ];

  return (
    <div className="admin-shell">
      <aside className={`admin-sidebar ${navOpen ? "open" : ""}`}>
        <div className="admin-sidebar-top"><Brand brandName={settingsDraft.brandName} city={settingsDraft.city} /><button type="button" onClick={() => setNavOpen(false)} aria-label="Close admin menu"><X size={20} /></button></div>
        <nav aria-label="Admin sections">
          {navItems.map((item) => <button type="button" key={item.id} className={tab === item.id ? "active" : ""} onClick={() => { setTab(item.id); setNavOpen(false); }}><span>{item.icon}{item.label}</span>{item.badge ? <b>{item.badge}</b> : null}</button>)}
        </nav>
        <div className="admin-user">
          <CircleUserRound size={20} />
          <div><strong>{data.publicData.settings.ownerName}</strong><span>{access.email}</span></div>
          {access.local ? (
            <span className="admin-local-badge">Local</span>
          ) : (
            <button type="button" onClick={() => void logout()} disabled={authSubmitting} aria-label="Sign out">
              <LogOut size={17} />
            </button>
          )}
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-topbar">
          <button className="admin-mobile-menu" type="button" onClick={() => setNavOpen(true)} aria-label="Open admin menu"><Menu /></button>
          <div><p>{settingsDraft.brandName} Admin</p><span>Changes update the public site everywhere.</span></div>
          <div className="admin-top-actions"><Link href="/" target="_blank"><Eye size={16} /> View live store</Link><span className={`save-state ${saving ? "saving" : ""}`}>{saving ? <LoaderCircle className="spin" size={15} /> : <Check size={15} />}{saving ? "Saving" : "Published"}</span></div>
        </header>

        <div className="admin-content">
          {error && <div className="admin-alert error" role="alert"><span>{error}</span><button type="button" onClick={() => setError("")} aria-label="Dismiss error"><X size={16} /></button></div>}
          {notice && <div className="admin-alert success" role="status"><Check size={16} /> {notice}</div>}

          {tab === "overview" && (
            <section className="admin-page">
              <div className="admin-page-title"><div><p>{adminDate}</p><h1>Good day, {settingsDraft.ownerName.trim().split(/\s+/)[0] || "there"}.</h1></div><button type="button" className="admin-primary" onClick={() => { openProductEditor({ ...emptyProduct, categorySlug: data.categories[0]?.slug ?? "" }); setTab("products"); }}><Plus size={17} /> Add product</button></div>
              <div className="stat-grid">
                <article><span>Published pieces</span><strong>{activeProducts}</strong><PackageOpen /><small>{data.products.length - activeProducts} hidden</small></article>
                <article><span>New messages</span><strong>{newMessages}</strong><Inbox /><small>{data.enquiries.length} total enquiries</small></article>
                <article><span>Visits · 30 days</span><strong>{totalVisits}</strong><BarChart3 /><small>Privacy-friendly count</small></article>
              </div>
              <div className="overview-grid">
                <article className="overview-panel"><div className="panel-head"><div><p>Recent messages</p><span>Latest enquiries from the storefront</span></div><button onClick={() => setTab("messages")}>View all <ChevronRight size={15} /></button></div>
                  <div className="mini-messages">{data.enquiries.slice(0, 4).map((item) => <button key={item.id} onClick={() => setTab("messages")}><span className={`message-dot ${item.status}`} /><div><strong>{item.name}</strong><p>{item.message}</p></div><time>{new Date(item.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</time></button>)}{!data.enquiries.length && <div className="admin-empty">No messages yet.</div>}</div>
                </article>
                <article className="overview-panel quick-admin"><div className="panel-head"><div><p>Quick edits</p><span>Most-used store controls</span></div></div><button onClick={() => setTab("store")}><Settings2 /><span><strong>Business details</strong><small>Owner, phone, address and hours</small></span><ChevronRight /></button><button onClick={() => setTab("kitty")}><Sparkles /><span><strong>Kitty settings</strong><small>Amount range and duration</small></span><ChevronRight /></button><button onClick={() => setTab("categories")}><Tags /><span><strong>Categories</strong><small>Rename, reorder or hide</small></span><ChevronRight /></button></article>
              </div>
            </section>
          )}

          {tab === "store" && (
            <section className="admin-page">
              <div className="admin-page-title"><div><p>Global settings</p><h1>Store details</h1><span>One save updates the owner name and contact information across the whole site.</span></div><button className="admin-primary" onClick={() => mutate("settings", "update", settingsDraft as unknown as Record<string, unknown>)} disabled={saving}><Save size={17} /> Save & publish</button></div>
              <div className="admin-form-layout">
                <div className="admin-form-card"><h2>Brand & hero</h2><div className="admin-form-grid"><label><span>Brand name</span><input value={settingsDraft.brandName} onChange={(event) => setSettingsDraft({ ...settingsDraft, brandName: event.target.value })} /></label><label><span>Owner name</span><input value={settingsDraft.ownerName} onChange={(event) => setSettingsDraft({ ...settingsDraft, ownerName: event.target.value })} /></label><label className="wide"><span>Hero eyebrow</span><input value={settingsDraft.eyebrow} onChange={(event) => setSettingsDraft({ ...settingsDraft, eyebrow: event.target.value })} /></label><label className="wide"><span>Hero headline</span><input value={settingsDraft.headline} onChange={(event) => setSettingsDraft({ ...settingsDraft, headline: event.target.value })} /></label><label className="wide"><span>Hero description</span><textarea rows={3} value={settingsDraft.tagline} onChange={(event) => setSettingsDraft({ ...settingsDraft, tagline: event.target.value })} /></label></div></div>
                <div className="admin-form-card"><h2>Contact & location</h2><div className="admin-form-grid"><label><span>Mobile number</span><input value={settingsDraft.phone} onChange={(event) => setSettingsDraft({ ...settingsDraft, phone: event.target.value })} placeholder="+91…" /></label><label><span>WhatsApp number</span><input value={settingsDraft.whatsapp} onChange={(event) => setSettingsDraft({ ...settingsDraft, whatsapp: event.target.value })} placeholder="Country code + number" /></label><label><span>Email</span><input type="email" value={settingsDraft.email} onChange={(event) => setSettingsDraft({ ...settingsDraft, email: event.target.value })} /></label><label><span>City</span><input value={settingsDraft.city} onChange={(event) => setSettingsDraft({ ...settingsDraft, city: event.target.value })} /></label><label className="wide"><span>Full address</span><textarea rows={3} value={settingsDraft.address} onChange={(event) => setSettingsDraft({ ...settingsDraft, address: event.target.value })} /></label><label className="wide"><span>Google Maps link</span><input value={settingsDraft.mapsUrl} onChange={(event) => setSettingsDraft({ ...settingsDraft, mapsUrl: event.target.value })} /></label><label className="wide"><span>Instagram link</span><input value={settingsDraft.instagram} onChange={(event) => setSettingsDraft({ ...settingsDraft, instagram: event.target.value })} /></label></div></div>
                <div className="admin-form-card"><h2>Opening hours</h2><div className="hours-editor">{settingsDraft.openingHours.map((hours, index) => <div key={hours.day}><strong>{hours.day}</strong><input value={hours.open} onChange={(event) => { const next = [...settingsDraft.openingHours]; next[index] = { ...hours, open: event.target.value }; setSettingsDraft({ ...settingsDraft, openingHours: next }); }} /><span>to</span><input value={hours.close} onChange={(event) => { const next = [...settingsDraft.openingHours]; next[index] = { ...hours, close: event.target.value }; setSettingsDraft({ ...settingsDraft, openingHours: next }); }} /><label className="switch-label"><input type="checkbox" checked={!hours.closed} onChange={(event) => { const next = [...settingsDraft.openingHours]; next[index] = { ...hours, closed: !event.target.checked }; setSettingsDraft({ ...settingsDraft, openingHours: next }); }} /><i /> Open</label></div>)}</div></div>
                <div className="admin-form-card"><h2>Store services</h2><label className="wide"><span>Comma-separated services</span><textarea rows={3} value={settingsDraft.services.join(", ")} onChange={(event) => setSettingsDraft({ ...settingsDraft, services: event.target.value.split(",").map((item) => item.trim()).filter(Boolean) })} /></label></div>
              </div>
            </section>
          )}

          {tab === "products" && (
            <section className="admin-page">
              <div className="admin-page-title"><div><p>Catalogue</p><h1>Products</h1><span>Add photos, change pricing and publish pieces from your phone.</span></div><button type="button" className="admin-primary" onClick={() => openProductEditor({ ...emptyProduct, categorySlug: data.categories[0]?.slug ?? "" })}><Plus size={17} /> Add product</button></div>
              <div className="product-admin-layout">
                <div className="product-admin-list">{data.products.map((product) => <button type="button" key={product.id} className={productDraft?.id === product.id ? "active" : ""} onClick={() => openProductEditor(productToDraft(product))}><img src={product.image_url || "/images/generated/chandi-ghar-mark.jpg"} alt="" loading="lazy" decoding="async" /><span><strong>{product.name}</strong><small>{product.category_slug} · {product.visible ? "Published" : "Hidden"}</small></span><ChevronRight size={17} /></button>)}{!data.products.length && <div className="admin-empty">No products yet. Add the first one.</div>}</div>
                <div className="product-editor">{!productDraft ? <div className="editor-placeholder"><PackageOpen /><h2>Select a product</h2><p>Choose a product to edit or add a new one.</p></div> : <ProductEditor draft={productDraft} setDraft={setProductDraft} categories={data.categories} price={productPrice} uploading={uploading} uploadImage={uploadImage} save={async () => { if (!productDraft.categorySlug) { setError("Add a category before saving this product."); return; } if (productDraft.visible && !productDraft.imageUrl.trim()) { setError("Add a product photo before publishing this piece."); return; } const ok = await mutate("product", productDraft.id ? "update" : "create", productDraft as unknown as Record<string, unknown>); if (ok) openProductEditor(null); }} remove={productDraft.id ? async () => { if (window.confirm(`Delete ${productDraft.name}?`)) { const ok = await mutate("product", "delete", { id: productDraft.id }); if (ok) openProductEditor(null); } } : undefined} saving={saving} close={() => openProductEditor(null)} />}</div>
              </div>
            </section>
          )}

          {tab === "categories" && (
            <section className="admin-page">
              <div className="admin-page-title"><div><p>Catalogue structure</p><h1>Categories</h1><span>Rename, reorder, hide or add categories. New categories start hidden until you add their details.</span></div><button type="button" className="admin-primary" onClick={async () => { const name = window.prompt("New category name"); if (name?.trim()) await mutate("category", "create", { name: name.trim(), slug: name.trim(), description: "", imageUrl: "", sortOrder: data.categories.length + 1, active: false }); }}><Plus size={17} /> Add category</button></div>
              <div className="category-admin-list">{data.categories.map((category) => <CategoryRow key={category.id} category={category} save={(payload) => mutate("category", "update", payload)} remove={async () => { if (window.confirm(`Delete ${category.name}? Products will not be deleted.`)) await mutate("category", "delete", { id: category.id }); }} />)}</div>
            </section>
          )}

          {tab === "kitty" && (
            <section className="admin-page">
              <div className="admin-page-title"><div><p>{kittyDraft.durationMonths}-month plan</p><h1>Kitty settings</h1><span>Control the contribution range and the copy visitors see.</span></div><button type="button" className="admin-primary" onClick={() => { if (kittyDraft.minAmount > kittyDraft.maxAmount) { setError("Minimum amount cannot be greater than maximum amount."); return; } void mutate("kitty", "update", kittyDraft as unknown as Record<string, unknown>); }} disabled={saving}><Save size={17} /> Save & publish</button></div>
              <div className="kitty-admin-grid"><div className="admin-form-card"><h2>Plan controls</h2><div className="admin-form-grid"><label><span>Minimum monthly amount</span><input type="number" min="1000" max="10000" step="1000" value={kittyDraft.minAmount} onChange={(event) => setKittyDraft({ ...kittyDraft, minAmount: Number(event.target.value) })} /></label><label><span>Maximum monthly amount</span><input type="number" min="1000" max="10000" step="1000" value={kittyDraft.maxAmount} onChange={(event) => setKittyDraft({ ...kittyDraft, maxAmount: Number(event.target.value) })} /></label><label><span>Amount step</span><input type="number" min="1000" max="10000" step="1000" value={kittyDraft.stepAmount} onChange={(event) => setKittyDraft({ ...kittyDraft, stepAmount: Number(event.target.value) })} /></label><label><span>Duration in months</span><input type="number" min="1" max="24" value={kittyDraft.durationMonths} onChange={(event) => setKittyDraft({ ...kittyDraft, durationMonths: Number(event.target.value) })} /></label><label className="wide"><span>Plan note / terms</span><textarea rows={5} value={kittyDraft.note} onChange={(event) => setKittyDraft({ ...kittyDraft, note: event.target.value })} /></label><label className="switch-label wide"><input type="checkbox" checked={kittyDraft.active} onChange={(event) => setKittyDraft({ ...kittyDraft, active: event.target.checked })} /><i /> Show kitty plan on the public site</label></div></div><div className="kitty-admin-preview"><p>Live preview</p><span>Monthly</span><strong>{currency.format(kittyDraft.minAmount)} — {currency.format(kittyDraft.maxAmount)}</strong><div>{Array.from({ length: kittyDraft.durationMonths }, (_, index) => <i key={index}>{index + 1}</i>)}</div><small>{kittyDraft.durationMonths} {kittyDraft.durationMonths === 1 ? "month" : "months"} · Maximum total {currency.format(kittyDraft.maxAmount * kittyDraft.durationMonths)}</small></div></div>
            </section>
          )}

          {tab === "messages" && (
            <section className="admin-page">
              <div className="admin-page-title"><div><p>Visitor inbox</p><h1>Messages</h1><span>Product questions, kitty interests and contact enquiries.</span></div></div>
              <div className="message-list">{data.enquiries.map((item) => <article key={item.id} className={item.status}><div className="message-top"><div><span className="message-type">{item.type}</span><time>{new Date(item.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}</time></div><div><select aria-label={`Status for ${item.name}`} value={item.status} onChange={(event) => void mutate("enquiry", "update", { id: item.id, status: event.target.value })}><option value="new">New</option><option value="read">Read</option><option value="resolved">Resolved</option></select><button type="button" onClick={() => { if (window.confirm("Delete this message?")) void mutate("enquiry", "delete", { id: item.id }); }} aria-label="Delete message"><Trash2 size={16} /></button></div></div><h2>{item.name}</h2><p>{item.message}</p>{item.kitty_amount ? <strong className="kitty-lead">Kitty interest: {currency.format(item.kitty_amount)} / month</strong> : null}<div className="message-contact">{item.phone && <a href={`tel:${item.phone}`}>{item.phone}</a>}{item.email && <a href={`mailto:${item.email}`}>{item.email}</a>}</div></article>)}{!data.enquiries.length && <div className="admin-empty"><Inbox /><h2>No messages yet</h2><p>New website enquiries will appear here.</p></div>}</div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}

function ProductEditor({ draft, setDraft, categories, price, uploading, uploadImage, save, remove, saving, close }: { draft: ProductDraft; setDraft: (draft: ProductDraft) => void; categories: RawCategory[]; price: { silver: number; subtotal: number; tax: number; total: number }; uploading: boolean; uploadImage: (file: File) => Promise<void>; save: () => Promise<void>; remove?: () => Promise<void>; saving: boolean; close: () => void }) {
  const field = <K extends keyof ProductDraft>(key: K, value: ProductDraft[K]) => setDraft({ ...draft, [key]: value });
  const handleSubmit = (event: FormEvent) => { event.preventDefault(); void save(); };
  return (
    <form onSubmit={handleSubmit} className="product-editor-form">
      <div className="editor-head"><div><p>{draft.id ? "Edit product" : "New product"}</p><h2>{draft.name || "Untitled piece"}</h2></div><button type="button" onClick={close} aria-label="Close editor"><X /></button></div>
      <label className="product-upload">
        <input type="file" accept="image/png,image/jpeg,image/webp" disabled={uploading} onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadImage(file); event.target.value = ""; }} />
        {draft.imageUrl ? <img src={draft.imageUrl} alt="" decoding="async" /> : <ImagePlus />}
        <span>{uploading ? <><LoaderCircle className="spin" /> Uploading…</> : <><Upload /> Upload product photo</>}</span>
      </label>
      <div className="admin-form-grid compact"><label><span>Product name</span><input required value={draft.name} onChange={(event) => field("name", event.target.value)} /></label><label><span>URL slug</span><input value={draft.slug} onChange={(event) => field("slug", event.target.value)} placeholder="Created from name" /></label><label><span>Category</span><select required value={draft.categorySlug} onChange={(event) => field("categorySlug", event.target.value)}><option value="" disabled>Select a category</option>{categories.map((category) => <option key={category.id} value={category.slug}>{category.name}</option>)}</select></label><label><span>Stock label</span><input value={draft.stockStatus} onChange={(event) => field("stockStatus", event.target.value)} /></label><label className="wide"><span>Short description</span><textarea rows={2} value={draft.shortDescription} onChange={(event) => field("shortDescription", event.target.value)} /></label><label className="wide"><span>Full description</span><textarea rows={4} value={draft.description} onChange={(event) => field("description", event.target.value)} /></label></div>
      <div className="price-editor"><h3>Price breakup</h3><div className="admin-form-grid compact"><label><span>Silver purity</span><input value={draft.metalPurity} onChange={(event) => field("metalPurity", event.target.value)} /></label><label><span>Weight (g)</span><input type="number" min="0" step="0.1" value={draft.weightG} onChange={(event) => field("weightG", Number(event.target.value))} /></label><label><span>Silver rate / g</span><input type="number" min="0" value={draft.silverRatePerG} onChange={(event) => field("silverRatePerG", Number(event.target.value))} /></label><label><span>Making charge</span><input type="number" min="0" value={draft.makingCharge} onChange={(event) => field("makingCharge", Number(event.target.value))} /></label><label><span>Discount</span><input type="number" min="0" value={draft.discount} onChange={(event) => field("discount", Number(event.target.value))} /></label><label><span>Tax / GST %</span><input type="number" min="0" step="0.1" value={draft.taxRate} onChange={(event) => field("taxRate", Number(event.target.value))} /></label></div><div className="price-preview"><span>Silver value <strong>{currency.format(price.silver)}</strong></span><span>Subtotal <strong>{currency.format(price.subtotal)}</strong></span><span>Tax <strong>{currency.format(price.tax)}</strong></span><span className="total">Final price <strong>{currency.format(price.total)}</strong></span></div></div>
      <div className="editor-switches"><label className="switch-label"><input type="checkbox" checked={draft.visible} onChange={(event) => field("visible", event.target.checked)} /><i /> Published</label><label className="switch-label"><input type="checkbox" checked={draft.featured} onChange={(event) => field("featured", event.target.checked)} /><i /> Featured</label></div>
      <div className="editor-actions">{remove && <button type="button" className="admin-danger" onClick={() => void remove()}><Trash2 size={16} /> Delete</button>}<button type="submit" className="admin-primary" disabled={saving || uploading}><Save size={16} /> {draft.id ? "Save product" : "Create product"}</button></div>
    </form>
  );
}

function CategoryRow({ category, save, remove }: { category: RawCategory; save: (payload: Record<string, unknown>) => Promise<boolean>; remove: () => Promise<void> }) {
  const [draft, setDraft] = useState({ id: category.id, name: category.name, slug: category.slug, description: category.description, imageUrl: category.image_url, sortOrder: category.sort_order, active: Boolean(category.active) });
  return <article><img src={draft.imageUrl || "/images/generated/chandi-ghar-mark.jpg"} alt="" loading="lazy" decoding="async" /><div className="category-row-fields"><input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} aria-label="Category name" /><input value={draft.slug} onChange={(event) => setDraft({ ...draft, slug: event.target.value })} aria-label="Category slug" /><input className="wide" value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} aria-label="Category description" /><input className="wide" value={draft.imageUrl} onChange={(event) => setDraft({ ...draft, imageUrl: event.target.value })} aria-label="Category image URL" /></div><div className="category-row-actions"><input type="number" value={draft.sortOrder} onChange={(event) => setDraft({ ...draft, sortOrder: Number(event.target.value) })} aria-label="Sort order" /><label className="switch-label"><input type="checkbox" checked={draft.active} onChange={(event) => setDraft({ ...draft, active: event.target.checked })} /><i /> Visible</label><button type="button" className="row-save" onClick={() => void save(draft)}><Save size={15} /> Save</button><button type="button" className="row-delete" onClick={() => void remove()} aria-label={`Delete ${draft.name}`}><Trash2 size={16} /></button></div></article>;
}
