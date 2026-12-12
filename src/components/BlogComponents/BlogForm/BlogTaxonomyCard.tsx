// src/components/BlogComponents/BlogForm/BlogTaxonomyCard.tsx
"use client";

import Link from "next/link";
import { Combobox } from "@/components/ui/combobox";
import { FormField, SectionCard } from "@/components/content/form-parts";
import type { BlogForm } from "./useBlogForm";

const DEFS_URL = "/icerik-yonetimi/tanimlamalar";

// Listede yoksa tanımlamalara yönlendirme (yeni sekmede; liste kendiliğinden yenilenir)
const MissingHint = ({ tip, label }: { tip: string; label: string }) => (
  <>
    Listede yoksa{" "}
    <Link href={`${DEFS_URL}?tip=${tip}`} target="_blank" className="underline hover:text-foreground">
      Tanımlamalar › {label}
    </Link>
  </>
);

export default function BlogTaxonomyCard({ form }: { form: BlogForm }) {
  const { values, errors, options, busy } = form;

  return (
    <>
      <SectionCard title="Sınıflandırma">
        <FormField
          label="Kategori"
          required
          error={errors.categoryId}
          description="Yazının sitede görüneceği bölüm"
        >
          <Combobox
            options={options.categories}
            value={values.categoryId}
            onChange={(v) => form.setField("categoryId", v)}
            placeholder="Kategori seçin"
            emptyText="Edebiyat yazısı kategorisi bulunamadı"
            error={!!errors.categoryId}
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

        <FormField label="Temalar">
          <Combobox
            multiple
            options={options.themes}
            value={values.themeIds}
            onChange={(v) => form.setField("themeIds", v)}
            placeholder="Tema seçin"
            emptyText="Tema bulunamadı"
            disabled={busy}
          />
        </FormField>

        <FormField label="Etiketler">
          <Combobox
            multiple
            options={options.tags}
            value={values.tagIds}
            onChange={(v) => form.setField("tagIds", v)}
            placeholder="Etiket seçin"
            emptyText="Etiket bulunamadı"
            disabled={busy}
          />
        </FormField>
      </SectionCard>

      <SectionCard title="İlgili Kayıtlar">
        <FormField label="İlgili Yazarlar" description={<MissingHint tip="yazar" label="Yazarlar" />}>
          <Combobox
            multiple
            options={options.authors}
            value={values.authorIds}
            onChange={(v) => form.setField("authorIds", v)}
            placeholder="Yazı yazarlarla ilgiliyse"
            emptyText="Yazar bulunamadı"
            disabled={busy}
          />
        </FormField>

        <FormField label="İlgili Eserler" description={<MissingHint tip="eser" label="Eserler" />}>
          <Combobox
            multiple
            options={options.works}
            value={values.workIds}
            onChange={(v) => form.setField("workIds", v)}
            placeholder="Yazıda ele alınan eserler"
            emptyText="Eser bulunamadı"
            disabled={busy}
          />
        </FormField>

        <FormField label="İlgili Şiirler" description={<MissingHint tip="siir" label="Şiirler" />}>
          <Combobox
            multiple
            options={options.poems}
            value={values.poemIds}
            onChange={(v) => form.setField("poemIds", v)}
            placeholder="Yazıda ele alınan şiirler"
            emptyText="Şiir bulunamadı"
            disabled={busy}
          />
        </FormField>
      </SectionCard>
    </>
  );
}