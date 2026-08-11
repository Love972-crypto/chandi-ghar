import Link from "next/link";

type BrandProps = {
  brandName?: string;
  city?: string;
  compact?: boolean;
};

export function Brand({ brandName = "CHANDI GHAR", city = "Chandigarh", compact = false }: BrandProps) {
  return (
    <Link href="/" className={`brand ${compact ? "brand-compact" : ""}`} aria-label={`${brandName} home`}>
      <img src="/images/generated/chandi-ghar-mark.webp" alt="" className="brand-mark" decoding="async" />
      <span className="brand-copy">
        <strong>{brandName}</strong>
        {!compact && <small>Fine silver · {city}</small>}
      </span>
    </Link>
  );
}
