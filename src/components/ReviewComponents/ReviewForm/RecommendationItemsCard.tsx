// src/components/ReviewComponents/ReviewForm/RecommendationItemsCard.tsx
"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Feather,
  GripVertical,
  Trash2,
} from "lucide-react";
import { Combobox } from "@/components/ui/combobox";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { FormField, SectionCard } from "@/components/content/form-parts";
import { cn } from "@/apilib/utils";
import { NUMBERED_FORMATS, type ReviewForm } from "./useReviewForm";

const WORKS_URL = "/icerik-yonetimi/tanimlamalar?tip=eser";
const POEMS_URL = "/icerik-yonetimi/tanimlamalar?tip=siir";
const NOTE_MAX = 400;

function Chips({ ids, names }: { ids: string[]; names: Map<string, string> }) {
  const items = ids.map((id) => names.get(id)).filter(Boolean) as string[];
  if (items.length === 0)
    return (
      <p className="text-xs text-muted-foreground">
        Kitap ekleyince otomatik dolar
      </p>
    );
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((n) => (
        <span key={n} className="text-[11px] rounded-full bg-muted px-2 py-0.5">
          {n}
        </span>
      ))}
    </div>
  );
}

export default function RecommendationItemsCard({
  form,
}: {
  form: ReviewForm;
}) {
  const {
    values,
    errors,
    options,
    busy,
    names,
    resolvedItems,
    suggestion,
    touched,
  } = form;
  const [addType, setAddType] = useState<"work" | "poem">("work");
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const numbered =
    !values.listFormat || NUMBERED_FORMATS.includes(values.listFormat);
  const added = new Set(values.items.map((i) => `${i.type}:${i.id}`));
  const addOptions = (
    addType === "work" ? options.works : options.poems
  ).filter((o) => !added.has(`${addType}:${o.value}`));

  const suggestedHint = (
    key: "periodIds" | "literaryTraditionIds",
    suggested: string[],
  ) =>
    !touched[key] && suggested.length > 0
      ? "Listedeki kitapların hepsinde ortak olduğu için önerildi"
      : "İsteğe bağlı. Seçilen kitapların hepsinde ortaksa kendiliğinden dolar";

  return (
    <>
      <SectionCard title="Önerilen Kitaplar">
        {/* Ekleme */}
        <FormField
          label="Listeye ekle"
          required
          error={errors.items}
          description={
            <>
              Listede yoksa{" "}
              <Link
                href={addType === "work" ? WORKS_URL : POEMS_URL}
                target="_blank"
                className="underline hover:text-foreground"
              >
                Tanımlamalar › {addType === "work" ? "Eserler" : "Şiirler"}
              </Link>{" "}
              bölümünden ekleyin (yeni sekmede açılır; liste kendiliğinden
              yenilenir).
            </>
          }
        >
          <div className="flex gap-2">
            <div className="flex shrink-0 rounded-md border border-input p-0.5">
              {(["work", "poem"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  disabled={busy}
                  onClick={() => setAddType(t)}
                  className={cn(
                    "px-2.5 h-7 rounded text-xs font-medium transition-colors",
                    addType === t
                      ? "bg-foreground text-background"
                      : "text-muted-foreground hover:bg-muted",
                  )}
                >
                  {t === "work" ? "Eser" : "Şiir"}
                </button>
              ))}
            </div>
            <div className="flex-1 min-w-0">
              <Combobox
                options={addOptions}
                value={null}
                onChange={(v) => form.addItem(addType, v)}
                placeholder={
                  addType === "work" ? "Kitap ara ve ekle" : "Şiir ara ve ekle"
                }
                searchPlaceholder={
                  addType === "work" ? "Kitap ara..." : "Şiir ara..."
                }
                emptyText={
                  addType === "work" ? "Kitap bulunamadı" : "Şiir bulunamadı"
                }
                error={!!errors.items}
                disabled={busy}
              />
            </div>
          </div>
        </FormField>

        {/* Liste */}
        {resolvedItems.length === 0 ? (
          <div className="rounded-md border border-dashed py-8 text-center text-xs text-muted-foreground">
            Henüz kitap eklenmedi
          </div>
        ) : (
          <ol className="flex flex-col gap-2">
            {resolvedItems.map((item, index) => (
              <li
                key={`${item.type}:${item.id}`}
                draggable={!busy}
                onDragStart={() => setDragIndex(index)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIndex !== null) form.moveItem(dragIndex, index);
                  setDragIndex(null);
                }}
                onDragEnd={() => setDragIndex(null)}
                className={cn(
                  "flex gap-3 rounded-md border bg-background p-2.5 transition-opacity",
                  dragIndex === index && "opacity-40",
                  item.missing && "border-destructive/50 bg-destructive/5",
                )}
              >
                <div className="flex flex-col items-center gap-1 pt-0.5">
                  <GripVertical className="w-3.5 h-3.5 text-muted-foreground cursor-grab" />
                  <span className="text-xs font-semibold tabular-nums text-muted-foreground w-5 text-center">
                    {numbered ? index + 1 : "•"}
                  </span>
                </div>

                {item.coverURL ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.coverURL}
                    alt=""
                    className="w-10 h-14 rounded object-cover shrink-0"
                  />
                ) : (
                  <div className="w-10 h-14 rounded bg-muted flex items-center justify-center shrink-0">
                    {item.type === "work" ? (
                      <BookOpen className="w-4 h-4 text-muted-foreground" />
                    ) : (
                      <Feather className="w-4 h-4 text-muted-foreground" />
                    )}
                  </div>
                )}

                <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">
                        {item.title}
                        {item.type === "poem" && (
                          <span className="ml-1.5 text-[10px] text-muted-foreground">
                            (şiir)
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {item.authorIds
                          .map((a) => names.authors.get(a))
                          .filter(Boolean)
                          .join(", ") || "Yazar yok"}
                        {item.review && (
                          <span className="ml-2 inline-flex rounded-full bg-emerald-50 px-1.5 py-px text-[10px] font-medium text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                            İncelemesi var
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="flex shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        disabled={busy || index === 0}
                        onClick={() => form.moveItem(index, index - 1)}
                        aria-label="Yukarı taşı"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        disabled={busy || index === resolvedItems.length - 1}
                        onClick={() => form.moveItem(index, index + 1)}
                        aria-label="Aşağı taşı"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive hover:text-destructive"
                        disabled={busy}
                        onClick={() => form.removeItem(index)}
                        aria-label="Listeden çıkar"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>

                  <Textarea
                    value={item.note}
                    onChange={(e) =>
                      form.setItemNote(index, e.target.value.slice(0, NOTE_MAX))
                    }
                    placeholder={
                      item.type === "poem"
                        ? "Neden bu şiir? (kısa not)"
                        : "Neden bu kitap? (kısa not)"
                    }
                    rows={2}
                    disabled={busy}
                    className="text-xs resize-none"
                  />
                </div>
              </li>
            ))}
          </ol>
        )}
      </SectionCard>

      <SectionCard title="Liste Ayarları">
        <FormField
          label="Liste Biçimi"
          description={
            numbered
              ? "Sitede numaralı gösterilir"
              : "Sitede numarasız gösterilir"
          }
        >
          <Combobox
            clearable
            options={options.listFormats}
            value={values.listFormat}
            onChange={(v) =>
              form.setField(
                "listFormat",
                (v as typeof values.listFormat) ?? null,
              )
            }
            placeholder="Biçim seçin (isteğe bağlı)"
            emptyText="Seçenek yok"
            disabled={busy}
          />
        </FormField>

        <FormField
          label="Yazarlar"
          description="Listedeki kitaplardan otomatik gelir"
        >
          <Chips ids={form.itemAuthorIds} names={names.authors} />
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Dönem / Akım"
            description={suggestedHint("periodIds", suggestion.periodIds)}
          >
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
          <FormField
            label="Edebiyat Geleneği"
            description={suggestedHint(
              "literaryTraditionIds",
              suggestion.traditionIds,
            )}
          >
            <Combobox
              multiple
              options={options.traditions}
              value={values.literaryTraditionIds}
              onChange={(v) => form.setField("literaryTraditionIds", v)}
              placeholder="Gelenek seçin"
              emptyText="Gelenek bulunamadı"
              disabled={busy}
            />
          </FormField>
        </div>
      </SectionCard>
    </>
  );
}
