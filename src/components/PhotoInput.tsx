"use client";

import { useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import { photoUrl, uploadPhoto } from "@/lib/client";
import { useI18n } from "@/lib/i18n";

export default function PhotoInput({
  value,
  onChange,
  label,
}: {
  value: string | null;
  onChange: (id: string | null) => void;
  label?: string;
}) {
  const { t } = useI18n();
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function pick(file?: File) {
    if (!file) return;
    setErr("");
    setBusy(true);
    try {
      onChange(await uploadPhoto(file));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = "";
    }
  }

  return (
    <div>
      {value ? (
        <div className="relative inline-block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photoUrl(value)} alt="Uploaded" className="h-40 w-auto rounded-2xl object-cover shadow-soft" />
          <button
            type="button"
            onClick={() => onChange(null)}
            className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-gray-900 text-white"
            aria-label="Remove photo"
          >
            <X size={14} />
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => ref.current?.click()} className="btn-outline" disabled={busy}>
          <Camera size={16} /> {busy ? t("rf.uploading") : (label ?? t("rf.addPhoto"))}
        </button>
      )}
      <input
        ref={ref}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => pick(e.target.files?.[0])}
      />
      {err && <p className="mt-1 text-sm text-red-600">{err}</p>}
    </div>
  );
}
