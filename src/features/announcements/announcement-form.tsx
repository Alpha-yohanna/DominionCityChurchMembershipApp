"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ImagePlus, X } from "lucide-react";
import { toast } from "sonner";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ChoiceCards } from "@/components/shared/choice-cards";
import { FormAlert } from "@/components/shared/form-alert";
import { FormField, fieldA11y } from "@/components/shared/form-field";
import { Spinner } from "@/components/shared/spinner";
import { ANNOUNCEMENT_IMAGE_MAX_BYTES, ANNOUNCEMENT_IMAGE_TYPES, announcementFormSchema } from "@/lib/validation/admin";
import { saveAnnouncementAction } from "./actions";

type Values = z.input<typeof announcementFormSchema>;

export function AnnouncementForm({
  id,
  defaults,
  currentImageUrl,
}: {
  id?: string;
  defaults?: Values;
  currentImageUrl?: string | null;
}) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(currentImageUrl ?? null);
  const [removeImage, setRemoveImage] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(announcementFormSchema),
    defaultValues: defaults ?? { title: "", description: "", publishMode: "now", publishDate: "", publishTime: "", expiryDate: "", expiryTime: "" },
  });
  const { errors } = form.formState;
  const mode = useWatch({ control: form.control, name: "publishMode" });
  const description = useWatch({ control: form.control, name: "description" }) ?? "";

  const objectUrl = useRef<string | null>(null);
  useEffect(
    () => () => {
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    },
    [],
  );

  function setLocalPreview(f: File | null) {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = f ? URL.createObjectURL(f) : null;
    setPreview(objectUrl.current);
  }

  function pickFile(f: File | undefined) {
    setImageError(null);
    if (!f) return;
    if (!(ANNOUNCEMENT_IMAGE_TYPES as readonly string[]).includes(f.type)) {
      setImageError("Upload a JPG, PNG or WebP image.");
      return;
    }
    if (f.size > ANNOUNCEMENT_IMAGE_MAX_BYTES) {
      setImageError("Images must be 3 MB or smaller.");
      return;
    }
    setFile(f);
    setLocalPreview(f);
    setRemoveImage(false);
  }

  const onSubmit = form.handleSubmit((values) => {
    setFormError(null);
    const fd = new FormData();
    if (id) fd.set("id", id);
    for (const [k, v] of Object.entries(values)) if (typeof v === "string") fd.set(k, v);
    if (file) fd.set("image", file);
    if (removeImage) fd.set("removeImage", "1");
    startTransition(async () => {
      try {
        const res = await saveAnnouncementAction(fd);
        if (res.ok) {
          toast.success(res.message ?? "Saved");
          router.push("/admin/announcements");
          router.refresh();
          return;
        }
        setFormError(res.error);
        for (const [k, m] of Object.entries(res.fieldErrors ?? {})) {
          if (k === "image") setImageError(m);
          else form.setError(k as keyof Values, { message: m });
        }
      } catch {
        setFormError("We couldn't reach the server. Check your connection and try again.");
      }
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-5 rounded-xl border bg-card p-5 shadow-xs sm:p-6">
        {formError && <FormAlert>{formError}</FormAlert>}
        <FormField htmlFor="title" label="Title" error={errors.title?.message}>
          <Input {...fieldA11y("title", errors.title?.message)} {...form.register("title")} />
        </FormField>
        <FormField htmlFor="description" label="Description" error={errors.description?.message} hint={`${description.length}/2000`}>
          <Textarea {...fieldA11y("description", errors.description?.message)} rows={7} maxLength={2000} {...form.register("description")} />
        </FormField>

        <FormField htmlFor="publishMode" label="Publishing" error={errors.publishMode?.message}>
          <Controller
            control={form.control}
            name="publishMode"
            render={({ field }) => (
              <ChoiceCards
                id="publishMode"
                label="Publishing"
                value={field.value}
                onChange={field.onChange}
                columns={3}
                options={[
                  { value: "now", label: "Publish now" },
                  { value: "schedule", label: "Set a time", description: "Goes live automatically" },
                  { value: "draft", label: "Save as draft", description: "Not visible to members" },
                ]}
              />
            )}
          />
        </FormField>
        {mode === "schedule" && (
          <div className="grid grid-cols-2 gap-4">
            <FormField htmlFor="publishDate" label="Publish date" error={errors.publishDate?.message}>
              <Input {...fieldA11y("publishDate", errors.publishDate?.message)} type="date" {...form.register("publishDate")} />
            </FormField>
            <FormField htmlFor="publishTime" label="Time (WAT)" error={errors.publishTime?.message}>
              <Input {...fieldA11y("publishTime", errors.publishTime?.message)} type="time" {...form.register("publishTime")} />
            </FormField>
          </div>
        )}
        <div className="grid grid-cols-2 gap-4">
          <FormField htmlFor="expiryDate" label="Expires on" optional error={errors.expiryDate?.message} hint="Hidden from members after this">
            <Input {...fieldA11y("expiryDate", errors.expiryDate?.message)} type="date" {...form.register("expiryDate")} />
          </FormField>
          <FormField htmlFor="expiryTime" label="Time (WAT)" optional hint="Defaults to 11:59 PM">
            <Input id="expiryTime" type="time" {...form.register("expiryTime")} />
          </FormField>
        </div>
      </div>

      <div className="space-y-4">
        <section className="rounded-xl border bg-card p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-brand-navy">Flyer image</h2>
          <p className="mt-1 text-xs text-muted-foreground">Optional · JPG, PNG or WebP · up to 3 MB</p>
          {preview && !removeImage ? (
            <div className="relative mt-3 overflow-hidden rounded-lg border">
              {/* eslint-disable-next-line @next/next/no-img-element -- local object-URL preview */}
              <img src={preview} alt="Flyer preview" className="aspect-[4/5] w-full object-cover" />
              <Button
                type="button"
                size="icon-sm"
                variant="secondary"
                className="absolute top-2 right-2"
                aria-label="Remove image"
                onClick={() => {
                  setFile(null);
                  setLocalPreview(null);
                  setRemoveImage(Boolean(currentImageUrl));
                  if (fileRef.current) fileRef.current.value = "";
                }}
              >
                <X aria-hidden />
              </Button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="mt-3 flex aspect-[4/5] w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed text-sm text-muted-foreground hover:border-brand/40 hover:text-brand"
            >
              <ImagePlus className="size-6" aria-hidden />
              Choose an image
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept={ANNOUNCEMENT_IMAGE_TYPES.join(",")}
            className="sr-only"
            aria-label="Flyer image"
            onChange={(e) => pickFile(e.target.files?.[0])}
          />
          {imageError && (
            <p className="mt-2 text-xs text-destructive" role="alert">
              {imageError}
            </p>
          )}
        </section>
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending && <Spinner />}
          {mode === "draft" ? "Save draft" : mode === "schedule" ? "Save & schedule" : "Publish"}
        </Button>
        <Button type="button" variant="ghost" className="w-full" onClick={() => router.back()} disabled={pending}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
