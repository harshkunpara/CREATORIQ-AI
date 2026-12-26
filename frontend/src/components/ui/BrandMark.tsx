import Image from "next/image";

export function BrandMark({ className }: { className?: string }) {
  return (
    <Image
      src="/creatoriq-icon.svg"
      alt=""
      aria-hidden="true"
      width={64}
      height={64}
      className={`shrink-0 object-contain ${className ?? ""}`}
      unoptimized
    />
  );
}

export function BrandWordmark() {
  return <span className="brand-wordmark">CreatorIQ <span>AI</span></span>;
}
