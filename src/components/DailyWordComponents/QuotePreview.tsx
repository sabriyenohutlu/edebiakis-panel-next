// src/components/DailyWordComponents/QuotePreview.tsx
import { cn } from "@/apilib/utils";

type Props = {
  text: string;
  author?: string;
  work?: string;
  translator?: string;
  size?: "md" | "lg";
};

export default function QuotePreview({ text, author, work, translator, size = "md" }: Props) {
  return (
    <figure className={cn("rounded-lg bg-muted/40 text-center", size === "lg" ? "px-8 py-14" : "px-6 py-8")}>
      <blockquote
        className={cn(
          "font-serif italic leading-relaxed whitespace-pre-line",
          size === "lg" ? "text-2xl" : "text-lg",
          !text && "text-muted-foreground",
        )}
      >
        “{text || "Alıntı burada görünecek"}”
      </blockquote>
      <figcaption className="mt-4 text-sm text-muted-foreground">
        — {author || "Yazar seçilmedi"}
        {work && <span className="italic">, {work}</span>}
        {translator && <span className="block text-xs mt-1">Çeviren: {translator}</span>}
      </figcaption>
    </figure>
  );
}