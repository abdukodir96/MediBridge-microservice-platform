import { useState } from "react";
import {
  deletePrivateFile,
  FILE_TYPES,
  fileErrorKey,
  MAX_FILE_BYTES,
  MAX_FILES,
  uploadPrivateFile,
  type FileErrorKey,
  type FilePurpose,
} from "@/lib/files";
import type { PrivateFile } from "@/lib/graphql/files";

export type FileUpload = ReturnType<typeof useFileUpload>;

// The files of one form. Each is uploaded as soon as it is chosen; the server
// removes them after a day if the form is never submitted. Lives in the form
// and not in FilePicker, so an upload goes on while another step is shown.
export function useFileUpload(purpose: FilePurpose, initialFiles: PrivateFile[] = []) {
  const [files, setFiles] = useState(initialFiles);
  const [uploading, setUploading] = useState<{ id: string; name: string }[]>([]);
  const [error, setError] = useState<FileErrorKey | null>(null);

  const add = async (chosen: File[]) => {
    const problem: FileErrorKey | null =
      files.length + uploading.length + chosen.length > MAX_FILES
        ? "limit"
        : chosen.some((file) => !FILE_TYPES.includes(file.type))
          ? "type"
          : chosen.some((file) => file.size > MAX_FILE_BYTES)
            ? "size"
            : null;
    setError(problem);
    if (problem) return;

    await Promise.all(
      chosen.map(async (file) => {
        const id = `${file.name}-${Math.random()}`;
        setUploading((current) => [...current, { id, name: file.name }]);
        try {
          const uploaded = await uploadPrivateFile(file, purpose);
          setFiles((current) => [...current, uploaded]);
        } catch (err) {
          setError(fileErrorKey(err));
        } finally {
          setUploading((current) => current.filter((item) => item.id !== id));
        }
      }),
    );
  };

  const remove = async (file: PrivateFile) => {
    setError(null);
    try {
      await deletePrivateFile(file);
    } catch (err) {
      const key = fileErrorKey(err);
      // Already gone is as good as removed
      if (key !== "missing") {
        setError(key);
        return;
      }
    }
    setFiles((current) => current.filter((item) => item._id !== file._id));
  };

  return { files, setFiles, uploading, error, setError, add, remove };
}
