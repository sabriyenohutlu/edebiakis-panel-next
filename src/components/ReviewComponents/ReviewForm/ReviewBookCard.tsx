// src/components/ReviewComponents/ReviewForm/ReviewBookCard.tsx
"use client";

import Link from "next/link";
import { AlertTriangle, BookOpen } from "lucide-react";
import { Combobox } from "@/components/ui/combobox";
import { FormField, SectionCard } from "@/components/content/form-parts";
import { cn } from "@/apilib/utils";
import { RATING_MAX, type ReviewForm } from "./useReviewForm";

// Eserden gelen, salt okunur liste
function InheritedChips({ ids, names }: { ids: string[]; names: Map<string, string> }) {
  const items = ids.map((id) => names.get(id)).filter(Boolean) as string[];
  if (items.length === 0) return <p className="text-xs text-muted-foreground">—</p>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((n) => (
        <span key={n} className="text-[11px] rounded-full bg-muted px-2 py-0.5">{n}</span>
      ))}
    </div>
  );
}

function RatingInput({
  value,
  onChange,
  disabled,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {Array.from({ length: RATING_MAX }, (_, i) => i + 1).map((n) => (
        <button
          key={n}
          type="button"
          disabled={disabled}
          onClick={() => onChange(value === n ? null : n)} // Aynı puana tekrar tıklamak kaldırır
          className={cn(
            "h-7 w-7 rounded-md border text-xs font-medium tabular-nums transition-colors disabled:opacity-50",
            value !== null && n <= value
              ? "bg-foreground text-background border-foreground"
              : "border-input text-muted-foreground hover:bg-muted",
          )}
        >
          {n}
        </button>
      ))}
      <span className="ml-2 text-xs text-muted-foreground tabular-nums">
        {value ? `${value}/${RATING_MAX}` : "Puan verilmedi"}
      </span>
    </div>
  );
}

const WORKS_URL = "/icerik-yonetimi/tanimlamalar?tip=eser";

export default function ReviewBookCard({ form }: { form: ReviewForm }) {
  const { values, errors, options, busy, selectedWork, isReview, inherited, names, config } = form;
  const year = selectedWork?.firstPublished?.year;

  return (
    <SectionCard title={config.workLabel}>
      <FormField
        label="Kitap"
        required
        error={errors.workId}
        description={
          form.workLocked ? (
            "Yayındaki incelemenin eseri değiştirilemez (adresi değişirdi)."
          ) : (
            <>
              Listede yoksa{" "}
              <Link href={WORKS_URL} target="_blank" className="underline hover:text-foreground">
                Tanımlamalar › Eserler
              </Link>{" "}
              bölümünden ekleyin (yeni sekmede açılır; liste kendiliğinden yenilenir).
            </>
          )
        }
      >
        <Combobox
          clearable
          options={options.works}
          value={values.workId}
          onChange={form.setWork}
          placeholder="Kitap seçin"
          searchPlaceholder="Kitap ara..."
          emptyText="Kitap bulunamadı"
          error={!!errors.workId}
          disabled={busy || form.workLocked}
        />
      </FormField>

      {form.existingReview && (
        <div className="flex gap-2 rounded-md border border-amber-300/60 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <p>
            Bu esere ait bir inceleme var:{" "}
            <Link href={config.routes.edit(form.existingReview.id)} className="underline font-medium">
              {form.existingReview.title}
            </Link>
            . İkinci bir bakış açısı Edebiyat Yazısı olarak girilir.
          </p>
        </div>
      )}

      {selectedWork && (
        <div className="flex items-center gap-3 rounded-md border bg-muted/30 p-2.5">
          {selectedWork.coverURL ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={selectedWork.coverURL} alt="" className="w-10 h-14 rounded object-cover shrink-0" />
          ) : (
            <div className="w-10 h-14 rounded bg-muted flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4 text-muted-foreground" />
            </div>
          )}
          <div className="min-w-0">
            <p className="text-sm font-medium truncate">{selectedWork.title}</p>
            <p className="text-xs text-muted-foreground">
              {[selectedWork.originalTitle, year && (year < 0 ? `MÖ ${Math.abs(year)}` : year)]
                .filter(Boolean)
                .join(" · ") || "Eser tanımı"}
            </p>
          </div>
        </div>
      )}

      {isReview ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Yazar" description="Eserden gelir">
              <InheritedChips ids={inherited.authorIds} names={names.authors} />
            </FormField>
                                   <FormField
              label="Tür"
              description={
                inherited.genreIds.length
                  ? "Eserden gelir"
                  : selectedWork
                    ? "Eserde tür yok. Seçtiğiniz tür eser kaydına yazılır"
                    : undefined
              }
            >
              {inherited.genreIds.length || !selectedWork ? (
                <InheritedChips ids={inherited.genreIds} names={names.genres} />
              ) : (
                <Combobox
                  multiple
                  options={options.genres}
                  value={values.genreIds}
                  onChange={(v) => form.setField("genreIds", v)}
                  placeholder="Tür seçin"
                  emptyText="Tür bulunamadı"
                  disabled={busy}
                />
              )}
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Dönem / Akım"
              description={
                inherited.periodIds.length
                  ? "Eserden gelir"
                  : selectedWork
                    ? "Eserde dönem yok. Seçtiğiniz dönem eser kaydına yazılır"
                    : undefined
              }
            >
              {inherited.periodIds.length || !selectedWork ? (
                <InheritedChips ids={inherited.periodIds} names={names.periods} />
              ) : (
                <Combobox
                  multiple
                  options={options.periods}
                  value={values.periodIds}
                  onChange={(v) => form.setField("periodIds", v)}
                  placeholder="Dönem seçin"
                  emptyText="Dönem bulunamadı"
                  disabled={busy}
                />
              )}
            </FormField>

            <FormField
              label="Edebiyat Geleneği"
              description={
                inherited.traditionIds.length
                  ? selectedWork?.literaryTraditionIds?.length ? "Eserden gelir" : "Yazardan gelir"
                  : selectedWork
                    ? "Eserde ve yazarda yok. Seçtiğiniz gelenek eser kaydına yazılır"
                    : undefined
              }
            >
              {inherited.traditionIds.length || !selectedWork ? (
                <InheritedChips ids={inherited.traditionIds} names={names.traditions} />
              ) : (
                <Combobox
                  multiple
                  options={options.traditions}
                  value={values.literaryTraditionIds}
                  onChange={(v) => form.setField("literaryTraditionIds", v)}
                  placeholder="Gelenek seçin"
                  emptyText="Gelenek bulunamadı"
                  disabled={busy}
                />
              )}
            </FormField>
          </div>

          <FormField label="Editör Puanı" description={`İsteğe bağlı, ${RATING_MAX} üzerinden`}>
            <RatingInput value={values.rating} onChange={(v) => form.setField("rating", v)} disabled={busy} />
          </FormField>
        </>
      ) : (
        // Kitap Önerisi: kendi ekranına ayrılana kadar eski alanlar
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Kitabın Yazarı" description="Kitap seçilince otomatik dolar">
            <Combobox
              clearable
              options={options.authors}
              value={values.authorId}
              onChange={(v) => form.setField("authorId", v)}
              placeholder="Yazar seçin"
              emptyText="Yazar bulunamadı"
              disabled={busy}
            />
          </FormField>
          <FormField label="Dönem / Akım" description="İsteğe bağlı">
            <Combobox
              multiple
              options={options.periods}
              value={values.periodIds}
              onChange={(v) => form.setField("periodIds", v)}
              placeholder="Dönem seçin"
              emptyText="Dönem bulunamadı"
              disabled={busy}
            />
          </FormField>
        </div>
      )}
    </SectionCard>
  );
}