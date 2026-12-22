"use client";

import { type ChangeEvent, type DragEvent, useId } from "react";
import { useTranslations } from "next-intl";
import { FileError, FileList } from "@/components/file-list";
import type { FileUpload } from "@/components/use-file-upload";
import { FILE_TYPES, MAX_FILES } from "@/lib/files";
import type { PrivateFile } from "@/lib/graphql/files";

export function FilePicker({
  upload,
  prompt,
  onRemove = upload.remove,
}: {
  upload: FileUpload;
  prompt: string;
  onRemove?: (file: PrivateFile) => Promise<void>;
}) {
  const t = useTranslations("files");
  const hintId = useId();
  const { files, uploading, error, add } = upload;

  const drop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    void add(Array.from(event.dataTransfer.files));
  };
  const choose = (event: ChangeEvent<HTMLInputElement>) => {
    void add(Array.from(event.target.files ?? []));
    event.target.value = ""; // so the same file can be chosen again
  };

  return (
    <div>
      {files.length + uploading.length < MAX_FILES && (
        <label
          onDragOver={(event) => event.preventDefault()}
          onDrop={drop}
          className="flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed border-brand-line px-5 py-7 text-center text-sm text-brand-muted transition focus-within:border-brand-teal-500 hover:border-brand-teal-500 hover:bg-brand-cream/60"
        >
          <span aria-hidden="true" className="text-3xl">📄</span>
          <span className="mt-2 font-semibold">{prompt}</span>
          <small id={hintId} className="mt-1">{t("hint", { max: MAX_FILES })}</small>
          <input
            type="file"
            multiple
            accept={FILE_TYPES.join(",")}
            aria-describedby={hintId}
            onChange={choose}
            className="sr-only"
          />
        </label>
      )}
      {uploading.length > 0 && (
        <ul role="status" className="mt-3 space-y-2">
          {uploading.map((item) => (
            <li
              key={item.id}
              className="flex min-w-0 items-center gap-3 rounded-xl bg-brand-cream px-4 py-3 text-sm text-brand-muted"
            >
              <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-brand-line border-t-brand-teal-700" />
              <span className="truncate">{t("uploading", { name: item.name })}</span>
            </li>
          ))}
        </ul>
      )}
      {files.length > 0 && (
        <div className="mt-3">
          <FileList files={files} onRemove={onRemove} />
        </div>
      )}
      {error && <FileError error={error} />}
    </div>
  );
}
