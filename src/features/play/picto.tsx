import Image from "next/image";

const GRID = 32;

export function Picto({
  src,
  alt = "",
  className,
}: {
  src: string;
  alt?: string;
  className?: string;
}) {
  return (
    <Image
      unoptimized
      loading="eager"
      src={src}
      alt={alt}
      width={GRID}
      height={GRID}
      className={className}
    />
  );
}
