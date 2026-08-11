"use client";

import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  Clock3,
  Gem,
  HeartHandshake,
  Instagram,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  Phone,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import type { Product, StorefrontData } from "@/app/lib/types";
import { calculateProductPrice } from "@/app/lib/types";
import { Brand } from "./Brand";
import { CustomCursor } from "./CustomCursor";

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

type SubmitState = "idle" | "sending" | "success" | "error";

function getTodayName() {
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    timeZone: "Asia/Kolkata",
  }).format(new Date());
}

function whatsappLink(number: string, message: string) {
  const clean = number.replace(/\D/g, "");
  return clean ? `https://wa.me/${clean}?text=${encodeURIComponent(message)}` : "#contact";
}

export function StorefrontClient({ data }: { data: StorefrontData }) {
  const { settings, categories, products, kitty } = data;
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [quickProduct, setQuickProduct] = useState<Product | null>(null);
  const [toast, setToast] = useState("");
  const [kittyAmount, setKittyAmount] = useState(kitty.minAmount);
  const [kittyFormOpen, setKittyFormOpen] = useState(false);
  const [kittySubmit, setKittySubmit] = useState<SubmitState>("idle");
  const [contactSubmit, setContactSubmit] = useState<SubmitState>("idle");
  const heroRef = useRef<HTMLElement>(null);

  const filteredProducts = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return products.filter((product) => {
      const categoryMatch = category === "all" || product.categorySlug === category;
      const searchMatch =
        !normalized ||
        `${product.name} ${product.shortDescription} ${product.categorySlug}`.toLowerCase().includes(normalized);
      return categoryMatch && searchMatch;
    });
  }, [category, products, query]);

  useEffect(() => {
    const revealItems = [...document.querySelectorAll<HTMLElement>("[data-reveal]")];
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      revealItems.forEach((item) => item.classList.add("is-visible"));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((entry) => entry.isIntersecting && entry.target.classList.add("is-visible")),
      { threshold: 0.12 },
    );
    revealItems.forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, [filteredProducts]);

  useEffect(() => {
    const key = `chandi-visit-${new Date().toISOString().slice(0, 10)}`;
    if (!sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, "1");
      fetch("/api/visits", { method: "POST" }).catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    document.body.classList.toggle("modal-open", Boolean(menuOpen || quickProduct));
    const closeOverlay = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenuOpen(false);
      setQuickProduct(null);
    };
    document.addEventListener("keydown", closeOverlay);
    return () => {
      document.body.classList.remove("modal-open");
      document.removeEventListener("keydown", closeOverlay);
    };
  }, [menuOpen, quickProduct]);

  const onHeroMove = (event: React.PointerEvent<HTMLElement>) => {
    if (event.pointerType !== "mouse") return;
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--hero-x", `${((event.clientX - rect.left) / rect.width - 0.5) * 12}px`);
    event.currentTarget.style.setProperty("--hero-y", `${((event.clientY - rect.top) / rect.height - 0.5) * 10}px`);
  };

  const shareProduct = async (product: Product) => {
    const url = `${window.location.origin}/product/${product.slug}`;
    const payload = { title: product.name, text: `See ${product.name} at ${settings.brandName}`, url };
    try {
      if (navigator.share) await navigator.share(payload);
      else {
        await navigator.clipboard.writeText(url);
        setToast("Product link copied");
      }
    } catch (error) {
      if (error instanceof Error && error.name !== "AbortError") setToast("Share link is ready to copy");
    }
  };

  const submitEnquiry = async (event: FormEvent<HTMLFormElement>, type: "contact" | "kitty") => {
    event.preventDefault();
    const setState = type === "kitty" ? setKittySubmit : setContactSubmit;
    setState("sending");
    const form = event.currentTarget;
    const formData = new FormData(form);
    const payload = Object.fromEntries(formData.entries());

    try {
      const response = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...payload, type, kittyAmount: type === "kitty" ? kittyAmount : null }),
      });
      if (!response.ok) throw new Error("Could not send enquiry");
      setState("success");
      form.reset();
    } catch {
      setState("error");
    }
  };

  const today = getTodayName();
  const kittyTotal = kittyAmount * kitty.durationMonths;
  const kittyRange = Math.max(0, kitty.maxAmount - kitty.minAmount);
  const kittyProgress = kittyRange > 0
    ? Math.min(100, Math.max(0, ((kittyAmount - kitty.minAmount) / kittyRange) * 100))
    : 100;
  const monthLabel = kitty.durationMonths === 1 ? "month" : "months";
  const fallbackImage = "/images/generated/chandi-ghar-mark.webp";

  return (
    <div className="site-shell">
      <CustomCursor />
      <header className="site-header">
        <Brand brandName={settings.brandName} city={settings.city} />
        <nav className="desktop-nav" aria-label="Main navigation">
          <a href="#collection">Collection</a>
          <a href="#kitty">Kitty plan</a>
          <a href="#story">Our craft</a>
          <a href="#visit">Visit</a>
        </nav>
        <div className="header-actions">
          <a className="header-contact" href="#contact">Enquire <ArrowUpRight size={15} /></a>
          <button className="icon-button menu-button" type="button" onClick={() => setMenuOpen(true)} aria-label="Open menu">
            <Menu size={22} />
          </button>
        </div>
      </header>

      <main>
        <section className="hero" ref={heroRef} onPointerMove={onHeroMove}>
          <img src="/images/generated/chandi-ghar-hero-silver-collection.webp" alt="A curated arrangement of sterling silver jewellery on charcoal stone" className="hero-image" decoding="async" fetchPriority="high" />
          <div className="hero-shade" />
          <div className="hero-grain" aria-hidden="true" />
          <div className="hero-copy">
            <p className="eyebrow hero-eyebrow"><span />{settings.eyebrow}</p>
            <h1>{settings.headline}</h1>
            <p className="hero-tagline">{settings.tagline}</p>
            <div className="hero-actions">
              <a href="#collection" className="button button-light magnetic" data-cursor-label="EXPLORE">Explore collection <ArrowDown size={17} /></a>
              <a href="#kitty" className="button button-glass magnetic">View kitty plan <ArrowRight size={17} /></a>
            </div>
          </div>
          <div className="hero-note glass-panel">
            <Sparkles size={17} />
            <div><strong>925 silver stories</strong><span>Chosen for {settings.city}, made to stay close.</span></div>
          </div>
          <div className="hero-index" aria-hidden="true"><span>01</span><i /></div>
        </section>

        <section className="category-section section-pad" aria-labelledby="categories-title">
          <div className="section-heading" data-reveal>
            <div><p className="eyebrow">Find your silver</p><h2 id="categories-title">Pieces for every ritual.</h2></div>
            <p>From the first everyday ring to the set saved for a celebration.</p>
          </div>
          <div className="category-rail" data-reveal>
            {categories.map((item, index) => (
              <button key={item.slug} type="button" className={`category-card ${category === item.slug ? "is-selected" : ""}`} aria-pressed={category === item.slug} onClick={() => {
                setCategory(item.slug);
                document.getElementById("collection")?.scrollIntoView({ behavior: "smooth" });
              }} data-cursor-label="VIEW">
                <img src={item.imageUrl || fallbackImage} alt="" loading="lazy" decoding="async" />
                <span className="category-number">0{index + 1}</span>
                <span className="category-meta"><strong>{item.name}</strong><small>{item.description}</small></span>
                <ArrowUpRight size={18} />
              </button>
            ))}
          </div>
        </section>

        <section className="collection-section section-pad" id="collection" aria-labelledby="collection-title">
          <div className="section-heading collection-heading" data-reveal>
            <div><p className="eyebrow">The silver edit</p><h2 id="collection-title">New in the house.</h2></div>
            <div className="catalog-search">
              <Search size={18} />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search rings, kada, panjeba…" aria-label="Search the collection" />
              {query && <button type="button" onClick={() => setQuery("")} aria-label="Clear search"><X size={16} /></button>}
            </div>
          </div>
          <div className="filter-row" data-reveal>
            <button type="button" className={category === "all" ? "active" : ""} aria-pressed={category === "all"} onClick={() => setCategory("all")}>All pieces</button>
            {categories.map((item) => <button key={item.slug} type="button" className={category === item.slug ? "active" : ""} aria-pressed={category === item.slug} onClick={() => setCategory(item.slug)}>{item.name}</button>)}
          </div>
          <div className="product-grid">
            {filteredProducts.map((product, index) => {
              const price = calculateProductPrice(product);
              return (
                <article className={`product-card product-card-${(index % 3) + 1}`} key={product.slug} data-reveal>
                  <button className="product-visual" type="button" data-cursor-label="VIEW" onClick={() => setQuickProduct(product)} aria-label={`Quick view ${product.name}`}>
                    <img src={product.imageUrl || fallbackImage} alt={product.name} loading="lazy" decoding="async" />
                    <span className="product-badge">{product.metalPurity}</span>
                    <span className="quick-view" aria-hidden="true"><ArrowUpRight size={18} /></span>
                  </button>
                  <div className="product-meta">
                    <div><p>{categories.find((item) => item.slug === product.categorySlug)?.name}</p><h3><Link href={`/product/${product.slug}`}>{product.name}</Link></h3></div>
                    <strong>{currency.format(price.total)}</strong>
                  </div>
                  <p className="product-description">{product.shortDescription}</p>
                </article>
              );
            })}
          </div>
          {!filteredProducts.length && <div className="empty-state"><Search size={24} /><h3>No silver found</h3><p>Try a different search or category.</p></div>}
        </section>

        {kitty.active && (
          <section className="kitty-section" id="kitty" aria-labelledby="kitty-title">
            <div className="kitty-orbit orbit-one" aria-hidden="true" /><div className="kitty-orbit orbit-two" aria-hidden="true" />
            <div className="kitty-copy" data-reveal>
              <p className="eyebrow eyebrow-light">The {settings.brandName} Kitty</p>
              <h2 id="kitty-title">{kitty.durationMonths} {monthLabel} to something timeless.</h2>
              <p>Choose what feels comfortable. We’ll keep the plan clear, personal and easy to follow.</p>
              <div className="kitty-points">
                <span><Check size={15} /> {currency.format(kitty.minAmount)} to {currency.format(kitty.maxAmount)} monthly</span>
                <span><Check size={15} /> Fixed {kitty.durationMonths}-month schedule</span>
                <span><Check size={15} /> Enrolment confirmed by the store</span>
              </div>
            </div>
            <div className="kitty-calculator glass-panel" data-reveal>
              <div className="calculator-head"><span>Your monthly amount</span><strong>{currency.format(kittyAmount)}</strong></div>
              <input className="kitty-range" type="range" min={kitty.minAmount} max={kitty.maxAmount} step={kitty.stepAmount} value={kittyAmount} onChange={(event) => setKittyAmount(Number(event.target.value))} aria-label="Monthly kitty amount" disabled={kittyRange === 0} style={{ "--range-progress": `${kittyProgress}%` } as React.CSSProperties} />
              <div className="range-labels"><span>{currency.format(kitty.minAmount)}</span><span>{currency.format(kitty.maxAmount)}</span></div>
              <div className="kitty-summary"><div><span>Duration</span><strong>{kitty.durationMonths} {monthLabel}</strong></div><div><span>Total contribution</span><strong>{currency.format(kittyTotal)}</strong></div></div>
              <div className="month-track" aria-label={`${kitty.durationMonths} monthly ${kitty.durationMonths === 1 ? "instalment" : "instalments"}`} style={{ gridTemplateColumns: `repeat(${Math.min(Math.max(kitty.durationMonths, 1), 10)}, minmax(0, 1fr))` }}>{Array.from({ length: kitty.durationMonths }, (_, index) => <span key={index}>M{index + 1}</span>)}</div>
              {!kittyFormOpen ? (
                <button className="button button-light button-wide" type="button" onClick={() => setKittyFormOpen(true)}>Start a conversation <ArrowRight size={17} /></button>
              ) : (
                <form className="kitty-mini-form" onSubmit={(event) => submitEnquiry(event, "kitty")}>
                  <input name="name" placeholder="Your name" aria-label="Your name" required />
                  <input name="phone" placeholder="Mobile number" aria-label="Mobile number" inputMode="tel" required />
                  <input name="message" type="hidden" value={`Interested in the ${currency.format(kittyAmount)} monthly kitty plan.`} readOnly />
                  <button className="button button-light" type="submit" disabled={kittySubmit === "sending"}>{kittySubmit === "sending" ? "Sending…" : "Send interest"} <Send size={16} /></button>
                  {kittySubmit === "success" && <p className="form-success" role="status"><Check size={15} /> Interest received. The store team can follow up with you.</p>}
                  {kittySubmit === "error" && <p className="form-error" role="alert">Couldn’t send right now. Please try again.</p>}
                </form>
              )}
              <p className="kitty-note">{kitty.note}</p>
            </div>
          </section>
        )}

        <section className="story-section section-pad" id="story" aria-labelledby="story-title">
          <div className="story-image" data-reveal>
            <img src="/images/generated/chandi-ghar-artisan-polishing-bangle.webp" alt="Artisan hands polishing a silver bangle" loading="lazy" decoding="async" />
            <span className="image-caption">Craft, seen up close · 925 silver</span>
          </div>
          <div className="story-copy" data-reveal>
            <p className="eyebrow">Made with attention</p>
            <h2 id="story-title">The beauty is in what the hand leaves behind.</h2>
            <p>We love silver with character: a precise edge, a softened curve, a line engraved by hand. Every piece is chosen to feel considered, wearable and distinctly yours.</p>
            <div className="story-signature"><span>Curated by</span><strong>{settings.ownerName}</strong><small>Owner, {settings.brandName}</small></div>
          </div>
        </section>

        <section className="promise-section section-pad" aria-labelledby="promise-title">
          <div className="section-heading" data-reveal>
            <div><p className="eyebrow">Our promise</p><h2 id="promise-title">Clarity in every detail.</h2></div>
            <p>Product information that is easy to understand before you decide.</p>
          </div>
          <div className="promise-grid">
            <article data-reveal><ShieldCheck /><span>01</span><h3>Purity shown</h3><p>Metal purity is displayed clearly with every product.</p></article>
            <article data-reveal><Gem /><span>02</span><h3>Price breakup</h3><p>Silver value, making charge, discount and tax—shown separately.</p></article>
            <article data-reveal><HeartHandshake /><span>03</span><h3>Personal help</h3><p>Ask about size, customisation or store availability directly.</p></article>
          </div>
        </section>

        <section className="visit-section section-pad" id="visit" aria-labelledby="visit-title">
          <div className="visit-intro" data-reveal>
            <p className="eyebrow">Come say hello</p><h2 id="visit-title">Your silver house in {settings.city}.</h2>{settings.address && <p>{settings.address}</p>}
            <div className="visit-actions">
              {settings.mapsUrl ? <a href={settings.mapsUrl} target="_blank" rel="noreferrer" className="button button-dark"><MapPin size={17} /> Get directions</a> : <a href="#contact" className="button button-dark"><MapPin size={17} /> Ask for directions</a>}
              {settings.phone && <a href={`tel:${settings.phone}`} className="text-link"><Phone size={16} /> {settings.phone}</a>}
            </div>
          </div>
          <div className="hours-card" data-reveal>
            <div className="card-title"><Clock3 /><div><p>Opening hours</p><span>Today’s row is highlighted</span></div></div>
            <div className="hours-list">
              {settings.openingHours.map((item) => <div key={item.day} className={item.day === today ? "is-today" : ""}><span>{item.day}{item.day === today && <small>Today</small>}</span><strong>{item.closed ? "Closed" : `${item.open} — ${item.close}`}</strong></div>)}
            </div>
          </div>
          <div className="services-card" data-reveal>
            <div className="card-title"><Sparkles /><div><p>At the store</p><span>Available services</span></div></div>
            <div className="service-pills">{settings.services.map((service) => <span key={service}>{service}</span>)}</div>
          </div>
        </section>

        <section className="contact-section" id="contact" aria-labelledby="contact-title">
          <div className="contact-copy" data-reveal>
            <p className="eyebrow eyebrow-light">A personal reply</p><h2 id="contact-title">Tell us what you’re looking for.</h2><p>Your message reaches the {settings.brandName} team directly, ready for a personal reply.</p>
            {(settings.phone || settings.email) && <div className="contact-lines">
              {settings.phone && <a href={`tel:${settings.phone}`}><Phone size={17} /><span>Call</span><strong>{settings.phone}</strong></a>}
              {settings.email && <a href={`mailto:${settings.email}`}><Mail size={17} /><span>Email</span><strong>{settings.email}</strong></a>}
            </div>}
          </div>
          <form className="contact-form" onSubmit={(event) => submitEnquiry(event, "contact")} data-reveal>
            <div className="field-row"><label><span>Your name</span><input name="name" required placeholder="Name" /></label><label><span>Mobile number</span><input name="phone" required inputMode="tel" placeholder="+91" /></label></div>
            <label><span>Email <small>optional</small></span><input name="email" type="email" placeholder="you@example.com" /></label>
            <label><span>Your message</span><textarea name="message" required rows={4} placeholder="I’m looking for a silver kada…" /></label>
            <button className="button button-light" type="submit" disabled={contactSubmit === "sending"}>{contactSubmit === "sending" ? "Sending…" : "Send enquiry"} <Send size={17} /></button>
            {contactSubmit === "success" && <p className="form-success" role="status"><Check size={15} /> Thank you. Your message has reached the store team.</p>}
            {contactSubmit === "error" && <p className="form-error" role="alert">Couldn’t send right now. Please try again.</p>}
          </form>
        </section>
      </main>

      <footer className="site-footer">
        <Brand brandName={settings.brandName} city={settings.city} /><p>925 silver, chosen with care in {settings.city}.</p>
        <div className="footer-links"><a href="#collection">Collection</a><a href="#kitty">Kitty</a><a href="#visit">Visit</a><a href="/admin">Owner login</a>{settings.instagram && <a href={settings.instagram} target="_blank" rel="noreferrer" aria-label="Instagram"><Instagram size={17} /></a>}</div>
        <small>© {new Date().getFullYear()} {settings.brandName}. Prices shown are indicative and may be confirmed by the store.</small>
      </footer>

      <a className="whatsapp-fab" href={whatsappLink(settings.whatsapp, `Hi ${settings.brandName}, I would like help choosing a silver piece.`)} target={settings.whatsapp ? "_blank" : undefined} rel={settings.whatsapp ? "noreferrer" : undefined} aria-label={settings.whatsapp ? "Chat on WhatsApp" : "Go to contact form"}>
        <MessageCircle size={23} /><span>{settings.whatsapp ? "WhatsApp" : "Enquire"}</span>
      </a>

      {menuOpen && (
        <div className="menu-overlay" role="dialog" aria-modal="true" aria-label="Site menu">
          <div className="menu-top"><Brand brandName={settings.brandName} city={settings.city} /><button type="button" onClick={() => setMenuOpen(false)} aria-label="Close menu"><X /></button></div>
          <nav>{[["Collection", "#collection"], ["Kitty plan", "#kitty"], ["Our craft", "#story"], ["Visit us", "#visit"], ["Contact", "#contact"]].map(([label, href], index) => <a key={href} href={href} onClick={() => setMenuOpen(false)}><span>0{index + 1}</span>{label}<ArrowUpRight /></a>)}</nav>
          <div className="menu-footer"><p>Owner</p><strong>{settings.ownerName}</strong><span>{settings.city}</span></div>
        </div>
      )}

      {quickProduct && (
        <div className="modal-backdrop">
          <button className="modal-scrim" type="button" onClick={() => setQuickProduct(null)} aria-label="Close quick view" />
          <section className="quick-modal" role="dialog" aria-modal="true" aria-labelledby="quick-title">
            <button className="modal-close" type="button" onClick={() => setQuickProduct(null)} aria-label="Close quick view"><X /></button>
            <div className="quick-image"><img src={quickProduct.imageUrl || fallbackImage} alt={quickProduct.name} decoding="async" /></div>
            <div className="quick-copy">
              <p className="eyebrow">{quickProduct.metalPurity}</p><h2 id="quick-title">{quickProduct.name}</h2><p>{quickProduct.shortDescription}</p>
              <strong className="quick-price">{currency.format(calculateProductPrice(quickProduct).total)}</strong><span className="stock-line"><i /> {quickProduct.stockStatus}</span>
              <div className="quick-actions"><Link className="button button-dark" href={`/product/${quickProduct.slug}`}>View details <ChevronRight size={17} /></Link><button className="icon-button" type="button" onClick={() => shareProduct(quickProduct)} aria-label="Share product"><Share2 size={19} /></button></div>
            </div>
          </section>
        </div>
      )}

      <div className={`toast ${toast ? "show" : ""}`} role="status">{toast}</div>
    </div>
  );
}
