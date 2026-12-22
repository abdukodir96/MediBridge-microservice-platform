"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { FileList } from "@/components/file-list";
import type { PrivateFile } from "@/lib/graphql/files";

export function FilesDialog({
  title,
  text,
  files,
  onRemove,
  onClose,
}: {
  title: string;
  text?: string;
  files: PrivateFile[];
  onRemove?: (file: PrivateFile) => Promise<void>;
  onClose: () => void;
}) {
  const t = useTranslations("files");
  const ref = useRef<HTMLDialogElement>(null);

  // Native dialog: keeps the keyboard inside and closes with Escape
  useEffect(() => {
    ref.current?.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-brand-line bg-white p-0 text-brand-ink shadow-2xl backdrop:bg-black/40"
    >
      <div className="p-5 sm:p-6">
        <h2 className="break-words font-serif text-xl font-semibold text-brand-teal-900">{title}</h2>
        {text && <p className="mt-1 text-sm text-brand-muted">{text}</p>}
        <div className="mt-4">
          {files.length > 0 ? (
            <FileList files={files} onRemove={onRemove} />
          ) : (
            <p className="text-sm text-brand-muted">{t("empty")}</p>
          )}
        </div>
        <div className="mt-5 text-right">
          <button
            type="button"
            onClick={() => ref.current?.close()}
            className="min-h-11 cursor-pointer rounded-xl bg-brand-teal-700 px-5 text-sm font-bold text-white transition hover:bg-brand-teal-900"
          >
            {t("close")}
          </button>
        </div>
      </div>
    </dialog>
  );
}
