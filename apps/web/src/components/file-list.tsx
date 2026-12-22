"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { downloadPrivateFile, fileErrorKey, formatFileSize, type FileErrorKey } from "@/lib/files";
import type { PrivateFile } from "@/lib/graphql/files";

// Licenses or medical documents, each with a download button
export function FileList({
  files,
  onRemove,
}: {
  files: PrivateFile[];
  onRemove?: (file: PrivateFile) => Promise<void>;
}) {
  const t = useTranslations("files");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<FileErrorKey | null>(null);

  const run = async (file: PrivateFile, action: (file: PrivateFile) => Promise<void>) => {
    setBusyId(file._id);
    setError(null);
    try {
      await action(file);
    } catch (err) {
      setError(fileErrorKey(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <ul className="space-y-2">
        {files.map((file) => (
          <li
            key={file._id}
            className="flex min-w-0 items-center gap-3 rounded-xl border border-brand-line bg-white py-2 pl-4 pr-2 text-sm"
          >
            <span aria-hidden="true">📄</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold text-brand-ink" title={file.fileName}>
                {file.fileName}
              </span>
              <span className="text-xs text-brand-muted">{formatFileSize(file.fileSize)}</span>
            </span>
            <button
              type="button"
              disabled={busyId !== null}
              onClick={() => void run(file, downloadPrivateFile)}
              aria-label={t("downloadNamed", { name: file.fileName })}
              className="min-h-10 shrink-0 cursor-pointer rounded-lg border border-brand-line px-3 text-xs font-bold text-brand-teal-700 transition hover:border-brand-teal-500 hover:bg-brand-cream disabled:cursor-not-allowed disabled:opacity-60"
            >
              {t("download")}
            </button>
            {onRemove && (
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() => void run(file, onRemove)}
                aria-label={t("removeNamed", { name: file.fileName })}
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-brand-muted transition hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-60"
              >
                ✕
              </button>
            )}
          </li>
        ))}
      </ul>
      {error && <FileError error={error} />}
    </div>
  );
}

export function FileError({ error }: { error: FileErrorKey }) {
  const t = useTranslations("files.errors");
  return (
    <p role="alert" className="mt-3 text-sm text-red-600">
      {t(error)}
    </p>
  );
}
