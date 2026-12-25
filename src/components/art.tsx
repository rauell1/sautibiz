import type { StaticImageData } from "next/image";
import { goodsArt } from "@/art";
import type { Picture } from "@/lib/goods";

/*
 * The 3D pictures are rendered with the scripts in tools/art. They are always
 * decorative: the words next to them say the same thing.
 */
export function Art({ src, className, eager }: { src: StaticImageData; className?: string; eager?: boolean }) {
  // The files are drawn at twice the size they are shown at.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src.src} width={Math.round(src.width / 2)} height={Math.round(src.height / 2)} alt="" className={className} loading={eager ? "eager" : "lazy"} decoding="async" />;
}

export const Goods = ({ name }: { name: Picture }) => <Art src={goodsArt[name]} className="good-art" />;
