"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/lib/plain-navigation";
import Swal from "sweetalert2";
import { useMutation, useQuery } from "@apollo/client/react";
import {
  GET_CLINIC_STATUS_COUNTS,
  GET_CLINICS_FOR_ADMIN,
  UPDATE_CLINIC_STATUS,
  type AdminClinic,
  type ClinicStatus,
} from "@/lib/graphql/admin";
import { FilesDialog } from "@/components/files-dialog";
import { useMessageClinic } from "@/lib/chat/use-message-clinic";

type TabValue = "ALL" | ClinicStatus;

const statusPillClass: Record<ClinicStatus, string> = {
  PENDING: "bg-amber-100 text-amber-700",
  VERIFIED: "bg-brand-teal-100 text-brand-teal-700",
  SUSPENDED: "bg-red-50 text-red-600",
};

export function AdminAllClinicsScreen() {
  const [tab, setTab] = useState<TabValue>("ALL");
  const { data: countsData } = useQuery(GET_CLINIC_STATUS_COUNTS);
  const { data, loading, error, refetch } = useQuery(GET_CLINICS_FOR_ADMIN, {
    variables: { input: { status: tab === "ALL" ? undefined : tab, limit: 50 } },
    // The owner may have added or removed licenses since the last visit
    fetchPolicy: "cache-and-network",
  });
  const [updateClinicStatus, { loading: updating }] = useMutation(UPDATE_CLINIC_STATUS);
  const { messageClinic, openingFor } = useMessageClinic();
  const tDialog = useTranslations("files.dialog");
  const [licensesOf, setLicensesOf] = useState<AdminClinic | null>(null);

  const counts = countsData?.getClinicStatusCounts;
  const clinics = data?.getClinicsForAdmin.list ?? [];

  const tabs: Array<{ value: TabValue; label: string; count?: number }> = [
    { value: "ALL", label: "All", count: counts?.total },
    { value: "PENDING", label: "Pending", count: counts?.pending },
    { value: "VERIFIED", label: "Verified", count: counts?.verified },
    { value: "SUSPENDED", label: "Suspended", count: counts?.suspended },
  ];

  const handleSuspend = async (clinic: AdminClinic) => {
    const result = await Swal.fire({
      icon: "warning",
      title: `Suspend ${clinic.clinicName}?`,
      text: "The clinic will be hidden from patients immediately.",
      showCancelButton: true,
      confirmButtonColor: "#c0574f",
      cancelButtonColor: "#64748b",
      confirmButtonText: "Suspend",
    });
    if (!result.isConfirmed) return;

    try {
      await updateClinicStatus({ variables: { clinicId: clinic._id, status: "SUSPENDED" } });
      await refetch();
      await Swal.fire({
        icon: "success",
        title: "Clinic suspended",
        confirmButtonColor: "#125453",
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (err) {
      await Swal.fire({
        icon: "error",
        title: "Couldn't suspend clinic",
        text: (err as Error).message,
        confirmButtonColor: "#125453",
      });
    }
  };

  const handleReinstate = async (clinic: AdminClinic) => {
    try {
      await updateClinicStatus({ variables: { clinicId: clinic._id, status: "VERIFIED" } });
      await refetch();
      await Swal.fire({
        icon: "success",
        title: "Clinic reinstated",
        confirmButtonColor: "#125453",
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (err) {
      await Swal.fire({
        icon: "error",
        title: "Couldn't reinstate clinic",
        text: (err as Error).message,
        confirmButtonColor: "#125453",
      });
    }
  };

  return (
    <div>
      <h1 className="font-serif text-[28px] font-semibold text-brand-teal-900">All Clinics</h1>
      <p className="mt-1 text-sm text-brand-muted">Every clinic on the platform, regardless of status.</p>

      <div className="mt-6 flex flex-wrap gap-1.5">
        {tabs.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => setTab(item.value)}
            className={`cursor-pointer rounded-full border px-4 py-2 text-xs font-semibold transition max-lg:min-h-10 ${
              tab === item.value
                ? "border-brand-teal-900 bg-brand-teal-900 text-white"
                : "border-brand-line text-brand-muted hover:bg-brand-cream"
            }`}
          >
            {item.label} ({item.count ?? "—"})
          </button>
        ))}
      </div>

      <div className="mt-5">
        {loading ? (
          <div className="flex min-h-[200px] items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-line border-t-brand-teal-700" />
          </div>
        ) : error ? (
          <p className="rounded-xl border border-dashed border-brand-line px-5 py-6 text-center text-sm text-brand-muted">
            Couldn&apos;t load clinics — {error.message}
          </p>
        ) : clinics.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-brand-line px-6 py-16 text-center text-sm text-brand-muted">
            No clinics in this category.
          </div>
        ) : (
          // Below 1280px every row becomes a small card: five columns do not fit
          <table className="block w-full border-collapse xl:table">
            <thead className="hidden xl:table-header-group">
              <tr>
                <th className="border-b border-brand-line px-3 py-2.5 text-left text-[11px] font-semibold text-brand-muted">
                  Clinic
                </th>
                <th className="border-b border-brand-line px-3 py-2.5 text-left text-[11px] font-semibold text-brand-muted">
                  Owner
                </th>
                <th className="border-b border-brand-line px-3 py-2.5 text-left text-[11px] font-semibold text-brand-muted">
                  Status
                </th>
                <th className="border-b border-brand-line px-3 py-2.5 text-left text-[11px] font-semibold text-brand-muted">
                  Rating
                </th>
                <th className="border-b border-brand-line px-3 py-2.5" />
              </tr>
            </thead>
            <tbody className="block xl:table-row-group">
              {clinics.map((clinic) => (
                <tr
                  key={clinic._id}
                  className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-brand-line py-4 xl:table-row"
                >
                  <td className="w-full text-sm font-semibold text-brand-ink xl:w-auto xl:border-b xl:border-brand-line xl:px-3 xl:py-3">
                    {clinic.clinicName}
                  </td>
                  <td className="w-full break-all text-xs text-brand-muted xl:w-auto xl:break-normal xl:border-b xl:border-brand-line xl:px-3 xl:py-3">
                    {clinic.owner.memberEmail}
                  </td>
                  <td className="xl:border-b xl:border-brand-line xl:px-3 xl:py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-1 text-[10.5px] font-bold ${statusPillClass[clinic.clinicStatus]}`}
                    >
                      {clinic.clinicStatus}
                    </span>
                  </td>
                  <td className="text-sm text-brand-ink xl:border-b xl:border-brand-line xl:px-3 xl:py-3">
                    {clinic.clinicReviewCount > 0
                      ? `${clinic.clinicRating.toFixed(1)} (${clinic.clinicReviewCount})`
                      : "—"}
                  </td>
                  <td className="w-full xl:w-auto xl:border-b xl:border-brand-line xl:px-3 xl:py-3">
                    <div className="flex flex-wrap gap-1.5 xl:flex-nowrap max-xl:*:inline-flex max-xl:*:min-h-10 max-xl:*:items-center max-xl:*:px-3 max-xl:*:text-xs xl:justify-end">
                      {clinic.licenses.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setLicensesOf(clinic)}
                          className="cursor-pointer rounded-md border border-brand-line px-2.5 py-1.5 text-[11px] font-semibold text-brand-teal-700"
                        >
                          📎 Licenses ({clinic.licenses.length})
                        </button>
                      )}
                      {clinic.clinicStatus === "VERIFIED" && (
                        <>
                          <Link
                            href={`/clinics/${clinic._id}`}
                            target="_blank"
                            className="rounded-md border border-brand-teal-100 bg-brand-teal-100 px-2.5 py-1.5 text-[11px] font-semibold text-brand-teal-700"
                          >
                            View
                          </Link>
                          <button
                            type="button"
                            disabled={updating}
                            onClick={() => handleSuspend(clinic)}
                            className="cursor-pointer rounded-md border border-red-200 px-2.5 py-1.5 text-[11px] font-semibold text-red-600 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            Suspend
                          </button>
                        </>
                      )}
                      {clinic.clinicStatus === "SUSPENDED" && (
                        <button
                          type="button"
                          disabled={updating}
                          onClick={() => handleReinstate(clinic)}
                          className="cursor-pointer rounded-md border border-brand-line px-2.5 py-1.5 text-[11px] font-semibold text-brand-muted disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          Reinstate
                        </button>
                      )}
                      {clinic.clinicStatus === "PENDING" && (
                        <Link
                          href="/admin"
                          className="rounded-md border border-brand-teal-100 bg-brand-teal-100 px-2.5 py-1.5 text-[11px] font-semibold text-brand-teal-700"
                        >
                          Review
                        </Link>
                      )}
                      <button
                        type="button"
                        disabled={openingFor === clinic.owner._id}
                        onClick={() => messageClinic(clinic.owner._id)}
                        className="cursor-pointer rounded-md border border-brand-line px-2.5 py-1.5 text-[11px] font-semibold text-brand-muted disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        💬 {openingFor === clinic.owner._id ? "..." : "Message"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {licensesOf && (
        <FilesDialog
          title={tDialog("licensesTitle", { clinic: licensesOf.clinicName })}
          files={licensesOf.licenses}
          onClose={() => setLicensesOf(null)}
        />
      )}
    </div>
  );
}
