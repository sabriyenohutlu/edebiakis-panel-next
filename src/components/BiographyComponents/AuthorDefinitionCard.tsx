// src/components/BiographyComponents/AuthorDefinitionCard.tsx
"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { UserRound } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/apilib/utils";
import { formatLiteraryDate } from "./AuthorSummary";
import type { BiographyForm } from "./useBiographyForm";

const AUTHORS_URL = "/icerik-yonetimi/tanimlamalar?tip=yazar";

const labelsOf = (ids: unknown, options: ComboboxOption[]) =>
  (Array.isArray(ids) ? ids : ids ? [ids] : [])
    .map((id) => options.find((o) => o.value === id)?.label)
    .filter(Boolean)
    .join(", ");

// Tanımda doluysa değer, boşsa giriş alanı
function Row({ label, filled, value, error, children }: {
  label: string; filled: boolean; value?: string | null; error?: string; children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[110px_minmax(0,1fr)] items-start gap-3 py-1.5">
      <span className="text-xs text-muted-foreground pt-1.5">{label}</span>
      <div className="min-w-0">
        {filled ? (
          <p className="text-sm pt-1">
            {value || "—"} <span className="ml-1 text-[10px] text-muted-foreground">Tanımdan</span>
          </p>
        ) : (
          <>
            {children}
            {error && <p className="text-[10px] text-destructive mt-1">{error}</p>}
          </>
        )}
      </div>
    </div>
  );
}

export default function AuthorDefinitionCard({ form }: { form: BiographyForm }) {
  const { selectedAuthor: a, authorHas: has, fill, options, busy, errors } = form;
  if (!a) return null;

  const anyEmpty = Object.values(has).some((v) => !v);
  const coverReady = !!(form.cover.file || form.cover.url);

  return (
    <div className="rounded-md border bg-muted/20 p-3 flex flex-col gap-2">
      <div className="flex items-center gap-3">
        {a.photoURL ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={a.photoURL as string} alt="" className="w-12 h-12 rounded-full object-cover shrink-0" />
        ) : (
          <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center shrink-0">
            <UserRound className="w-5 h-5 text-muted-foreground" />
          </div>
        )}
        <div className="min-w-0">
          <p className="text-sm font-medium">{String(a.fullName)}</p>
          {a.shortBio && <p className="text-xs text-muted-foreground line-clamp-2">{String(a.shortBio)}</p>}
        </div>
      </div>

      {anyEmpty && (
        <p className="text-[11px] text-muted-foreground">
          Tanımda boş olan alanları burada doldurabilirsiniz; kaydedince{" "}
          <Link href={AUTHORS_URL} target="_blank" className="underline hover:text-foreground">
            yazar tanımına
          </Link>{" "}
          yazılır.
        </p>
      )}

      <div className="divide-y">
        <Row label="Doğum" filled={has.birthDate && has.birthPlaceId}
          value={[formatLiteraryDate(a.birthDate as never), labelsOf(a.birthPlaceId, options.places)].filter(Boolean).join(", ")}
          error={errors.birthYear}>
          <div className="flex gap-2">
            {has.birthDate ? (
              <span className="text-sm pt-1 shrink-0">{formatLiteraryDate(a.birthDate as never)}</span>
            ) : (
              <Input value={fill.birthYear} onChange={(e) => form.setFill("birthYear", e.target.value.trim())}
                placeholder="Yıl" inputMode="numeric" disabled={busy}
                className={cn("h-8 w-24 text-sm", errors.birthYear && "border-destructive")} />
            )}
            {has.birthPlaceId ? (
              <span className="text-sm pt-1">{labelsOf(a.birthPlaceId, options.places)}</span>
            ) : (
              <div className="flex-1 min-w-0">
                <Combobox clearable options={options.places} value={fill.birthPlaceId}
                  onChange={(v) => form.setFill("birthPlaceId", v)} placeholder="Doğum yeri"
                  emptyText="Yer bulunamadı" disabled={busy} />
              </div>
            )}
          </div>
        </Row>

        <Row label="Ölüm" filled={has.deathDate && has.deathPlaceId}
          value={[formatLiteraryDate(a.deathDate as never), labelsOf(a.deathPlaceId, options.places)].filter(Boolean).join(", ")}
          error={errors.deathYear}>
          <div className="flex gap-2">
            {has.deathDate ? (
              <span className="text-sm pt-1 shrink-0">{formatLiteraryDate(a.deathDate as never)}</span>
            ) : (
              <Input value={fill.deathYear} onChange={(e) => form.setFill("deathYear", e.target.value.trim())}
                placeholder="Yıl" inputMode="numeric" disabled={busy}
                className={cn("h-8 w-24 text-sm", errors.deathYear && "border-destructive")} />
            )}
            {has.deathPlaceId ? (
              <span className="text-sm pt-1">{labelsOf(a.deathPlaceId, options.places)}</span>
            ) : (
              <div className="flex-1 min-w-0">
                <Combobox clearable options={options.places} value={fill.deathPlaceId}
                  onChange={(v) => form.setFill("deathPlaceId", v)} placeholder="Ölüm yeri (yaşıyorsa boş)"
                  emptyText="Yer bulunamadı" disabled={busy} />
              </div>
            )}
          </div>
        </Row>

        <Row label="Milliyet" filled={has.nationalityIds} value={labelsOf(a.nationalityIds, options.nationalities)}>
          <Combobox multiple options={options.nationalities} value={fill.nationalityIds}
            onChange={(v) => form.setFill("nationalityIds", v)} placeholder="Milliyet seçin"
            emptyText="Milliyet bulunamadı" disabled={busy} />
        </Row>

        <Row label="Dönem / Akım" filled={has.periodIds} value={labelsOf(a.periodIds, options.periods)}>
          <Combobox multiple options={options.periods} value={fill.periodIds}
            onChange={(v) => form.setFill("periodIds", v)} placeholder="Dönem seçin"
            emptyText="Dönem bulunamadı" disabled={busy} />
        </Row>

        <Row label="Gelenek" filled={has.literaryTraditionIds} value={labelsOf(a.literaryTraditionIds, options.traditions)}>
          <Combobox multiple options={options.traditions} value={fill.literaryTraditionIds}
            onChange={(v) => form.setFill("literaryTraditionIds", v)} placeholder="Gelenek seçin"
            emptyText="Gelenek bulunamadı" disabled={busy} />
        </Row>

        <Row label="Fotoğraf" filled={has.photoURL} value="Var">
          <label className={cn("flex items-center gap-2 text-xs pt-1", !coverReady && "text-muted-foreground")}>
            <Checkbox checked={fill.useCoverAsPhoto} disabled={busy || !coverReady}
              onCheckedChange={(v) => form.setFill("useCoverAsPhoto", v === true)} />
            {coverReady ? "Kapak görselini yazarın fotoğrafı olarak da kaydet" : "Tanımda yok. Kapak görseli eklerseniz yazara da kaydedebilirsiniz"}
          </label>
        </Row>
      </div>
    </div>
  );
}