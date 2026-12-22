"use client";

import { useTranslations } from "next-intl";
import Swal from "sweetalert2";
import { useQuery } from "@apollo/client/react";
import { FilePicker } from "@/components/file-picker";
import { useFileUpload } from "@/components/use-file-upload";
import { GET_MY_LICENSES, type PrivateFile } from "@/lib/graphql/files";

// The licenses of a clinic that already exists: added and removed right away
export function ClinicLicenses() {
  const t = useTranslations("files.licenses");
  const { data, loading } = useQuery(GET_MY_LICENSES, { fetchPolicy: "no-cache" });

  return (
    <section className="rounded-2xl border border-brand-line bg-white p-5 sm:p-8">
      <h2 className="text-base font-bold text-brand-ink">{t("title")}</h2>
      <p className="mb-4 mt-1 text-sm leading-6 text-brand-muted">{t("text")}</p>
      {data ? (
        <LicenseFiles licenses={data.getMyClinic.licenses} />
      ) : (
        <p className="text-sm text-brand-muted">{loading ? t("loading") : t("loadError")}</p>
      )}
    </section>
  );
}

function LicenseFiles({ licenses }: { licenses: PrivateFile[] }) {
  const t = useTranslations("files.licenses");
  const upload = useFileUpload("CLINIC_LICENSE", licenses);

  const confirmRemove = async (file: PrivateFile) => {
    const { isConfirmed } = await Swal.fire({
      icon: "warning",
      titleText: t("removeTitle"),
      text: t("removeText", { name: file.fileName }),
      showCancelButton: true,
      confirmButtonText: t("removeConfirm"),
      cancelButtonText: t("removeCancel"),
      confirmButtonColor: "#c0574f",
      cancelButtonColor: "#64748b",
    });
    if (isConfirmed) await upload.remove(file);
  };

  return <FilePicker upload={upload} prompt={t("prompt")} onRemove={confirmRemove} />;
}
