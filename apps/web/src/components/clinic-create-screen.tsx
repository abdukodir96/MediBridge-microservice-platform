"use client";

import {
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useTranslations } from "next-intl";
import { useMutation, useQuery } from "@apollo/client/react";
import {
  inputClass,
  LANG_OPTIONS,
  MultiSelectPills,
  ProfileField,
  SPECIALTY_OPTIONS,
} from "@/components/clinic-form-fields";
import { ClinicLicenses } from "@/components/clinic-licenses";
import { FilePicker } from "@/components/file-picker";
import { useMemberType } from "@/components/nav-auth-links";
import { useFileUpload } from "@/components/use-file-upload";
import { Link } from "@/i18n/navigation";
import { uploadImageToCloudinary } from "@/lib/cloudinary";
import type { Clinic, ClinicSpecialty, MemberLang } from "@/lib/graphql/clinics";
import { errorCode, isLoginRequired, isServerError } from "@/lib/graphql/errors";
import { CREATE_CLINIC, GET_MY_CLINIC, hasNoClinicYet } from "@/lib/graphql/my-clinic";
import { Link as PlainLink } from "@/lib/plain-navigation";

// Same limits as ClinicInput in apps/core
const NAME_MIN = 2;
const NAME_MAX = 100;
const ADDRESS_MAX = 300;
const DESCRIPTION_MAX = 5000;
const MAX_PHOTOS = 10;
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const PHOTO_TYPES = ["image/jpeg", "image/png"];

const primaryButton =
  "inline-flex min-h-12 items-center justify-center rounded-xl bg-brand-teal-700 px-6 text-sm font-bold text-white transition hover:bg-brand-teal-900 disabled:cursor-not-allowed disabled:opacity-60";
const secondaryButton =
  "inline-flex min-h-12 items-center justify-center rounded-xl border border-brand-line bg-white px-6 text-sm font-semibold text-brand-teal-700 transition hover:border-brand-teal-500 hover:bg-brand-cream";

const noopSubscribe = () => () => {};

// The login lives in localStorage, which the server can't read: until the
// browser takes over, show a spinner instead of telling an owner to log in.
const useIsBrowser = () => useSyncExternalStore(noopSubscribe, () => true, () => false);

export function ClinicCreateScreen() {
  const t = useTranslations("clinicCreate");
  const isBrowser = useIsBrowser();
  const memberType = useMemberType();

  return (
    <main className="flex-1 bg-white">
      <div className="mx-auto w-full max-w-[1180px] px-5 py-8 sm:px-8 sm:py-11">
        <h1 className="font-serif text-3xl font-semibold text-brand-teal-900 sm:text-4xl">
          {t("title")}
        </h1>
        <p className="mt-2 text-sm text-brand-muted sm:text-base">{t("subtitle")}</p>

        <div className="mt-7 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
          {!isBrowser ? (
            <Spinner />
          ) : memberType === "CLINIC" ? (
            <OwnerContent />
          ) : memberType ? (
            <Notice title={t("wrongAccount.title")} text={t("wrongAccount.text")}>
              <Link href="/clinics" className={secondaryButton}>
                {t("wrongAccount.browse")}
              </Link>
            </Notice>
          ) : (
            <Notice title={t("guest.title")} text={t("guest.text")}>
              <Link href="/signup" className={primaryButton}>
                {t("guest.signup")}
              </Link>
              <Link href="/login" className={secondaryButton}>
                {t("guest.login")}
              </Link>
            </Notice>
          )}

          <NextSteps />
        </div>
      </div>
    </main>
  );
}

function OwnerContent() {
  const t = useTranslations("clinicCreate");
  // Not cache-only: an admin may have approved the clinic since the last visit
  const { data, loading, error, refetch } = useQuery(GET_MY_CLINIC, {
    fetchPolicy: "cache-and-network",
  });
  const [created, setCreated] = useState<Clinic | null>(null);

  const clinic = data?.getMyClinic ?? created;
  if (clinic) {
    return (
      <div className="min-w-0 space-y-6">
        <ClinicStatusNotice clinic={clinic} />
        <ClinicLicenses />
      </div>
    );
  }
  if (loading) return <Spinner />;
  if (error && isLoginRequired(error)) {
    return (
      <Notice title={t("expired.title")} text={t("expired.text")}>
        <Link href="/login" className={primaryButton}>
          {t("guest.login")}
        </Link>
      </Notice>
    );
  }
  if (error && !hasNoClinicYet(error)) {
    return (
      <Notice title={t("loadError.title")} text={t("loadError.text")}>
        <button type="button" onClick={() => void refetch()} className={primaryButton}>
          {t("loadError.retry")}
        </button>
      </Notice>
    );
  }

  return (
    <ClinicCreateForm
      onCreated={setCreated}
      // Created in another tab meanwhile: load it and show its status
      onAlreadyExists={() => void refetch()}
    />
  );
}

function ClinicStatusNotice({ clinic }: { clinic: Clinic }) {
  const t = useTranslations("clinicCreate.status");
  const status = clinic.clinicStatus ?? "PENDING";
  const tone = {
    PENDING: { box: "border-amber-200 bg-amber-50", icon: "bg-amber-500", symbol: "⏳" },
    VERIFIED: { box: "border-brand-teal-100 bg-brand-teal-100/50", icon: "bg-emerald-600", symbol: "✓" },
    SUSPENDED: { box: "border-red-200 bg-red-50", icon: "bg-red-600", symbol: "!" },
  }[status];

  return (
    <section role="status" className={`rounded-2xl border p-6 sm:p-8 ${tone.box}`}>
      <div className="flex items-start gap-4">
        <span
          aria-hidden="true"
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-bold text-white ${tone.icon}`}
        >
          {tone.symbol}
        </span>
        <div className="min-w-0">
          <h2 className="font-serif text-2xl font-semibold text-brand-teal-900">
            {t(`${status}.title`)}
          </h2>
          <p className="mt-2 text-sm leading-6 text-brand-muted">{t(`${status}.text`)}</p>
        </div>
      </div>

      <div className="mt-6 rounded-xl border border-brand-line bg-white p-5">
        <p className="break-words font-bold text-brand-ink">{clinic.clinicName}</p>
        <p className="mt-1 break-words text-sm text-brand-muted">📍 {clinic.clinicAddress}</p>
      </div>

      <div className="mt-6 flex flex-wrap gap-3">
        <PlainLink href="/dashboard/clinic" className={primaryButton}>
          {t("dashboard")}
        </PlainLink>
        {status === "VERIFIED" ? (
          <Link href={`/clinics/${clinic._id}`} className={secondaryButton}>
            {t("publicPage")}
          </Link>
        ) : (
          <PlainLink href="/dashboard/clinic/profile" className={secondaryButton}>
            {t("editProfile")}
          </PlainLink>
        )}
      </div>
    </section>
  );
}

type FieldName = "name" | "address" | "description" | "specialties";
type FormErrorKey = "network" | "expired" | "unverified" | "tooMany" | "generic";

function ClinicCreateForm({
  onCreated,
  onAlreadyExists,
}: {
  onCreated: (clinic: Clinic) => void;
  onAlreadyExists: () => void;
}) {
  const t = useTranslations("clinicCreate.form");
  const tClinics = useTranslations("clinics");
  const tLicenses = useTranslations("files.licenses");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [description, setDescription] = useState("");
  const [specialties, setSpecialties] = useState<ClinicSpecialty[]>([]);
  const [langs, setLangs] = useState<MemberLang[]>([]);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const licenses = useFileUpload("CLINIC_LICENSE");
  const [showErrors, setShowErrors] = useState(false);
  const [submitError, setSubmitError] = useState<{ key: FormErrorKey; detail?: string } | null>(null);
  const [createClinic, { loading }] = useMutation(CREATE_CLINIC, {
    // The dashboard reads this query: without it, "You haven't created a
    // clinic yet" could still show right after submitting.
    update: (cache, { data }) => {
      if (!data) return;
      cache.writeQuery({ query: GET_MY_CLINIC, data: { getMyClinic: data.createClinic } });
    },
  });

  const uploadingPhotos = photos.some((photo) => photo.url === null);
  const uploading = uploadingPhotos || licenses.uploading.length > 0;
  const trimmedName = name.trim();
  const invalid: Partial<Record<FieldName, string>> = {
    ...((trimmedName.length < NAME_MIN || trimmedName.length > NAME_MAX) && {
      name: t("nameError", { min: NAME_MIN, max: NAME_MAX }),
    }),
    ...(!address.trim() && { address: t("addressError") }),
    ...(specialties.length === 0 && { specialties: t("specialtiesError") }),
  };
  const errors = showErrors ? invalid : {};

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading || uploading) return;
    setSubmitError(null);

    const firstInvalid = Object.keys(invalid)[0];
    if (firstInvalid) {
      setShowErrors(true);
      document.getElementById(`clinic-${firstInvalid}`)?.focus();
      return;
    }

    try {
      const { data } = await createClinic({
        variables: {
          input: {
            clinicName: trimmedName,
            clinicAddress: address.trim(),
            clinicDesc: description.trim(),
            clinicSpecialties: specialties,
            clinicLangs: langs,
            clinicImages: photos.flatMap((photo) => photo.url ?? []),
            clinicLicenseIds: licenses.files.map((file) => file._id),
          },
        },
      });
      if (data) {
        onCreated(data.createClinic);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch (error) {
      const message = (error as Error).message;
      if (message.includes("already have a clinic")) onAlreadyExists();
      else if (isLoginRequired(error)) setSubmitError({ key: "expired" });
      else if (errorCode(error) === "EMAIL_NOT_VERIFIED") setSubmitError({ key: "unverified" });
      else if (errorCode(error) === "FILE_UNAVAILABLE") {
        // Removed from the server after a day without submitting
        licenses.setFiles([]);
        licenses.setError("gone");
        document.getElementById("clinic-licenses")?.scrollIntoView({ block: "center" });
      }
      else if (!isServerError(error)) setSubmitError({ key: "network" });
      else if (message.includes("Too Many Requests")) setSubmitError({ key: "tooMany" });
      else setSubmitError({ key: "generic", detail: message });
    }
  };

  return (
    <form noValidate onSubmit={submit} className="min-w-0">
      <FormCard title={t("basicsTitle")}>
        <ProfileField label={t("nameLabel")} required error={errors.name}>
          <input
            id="clinic-name"
            aria-label={t("nameLabel")}
            aria-required="true"
            aria-invalid={Boolean(errors.name)}
            autoComplete="organization"
            maxLength={NAME_MAX}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={t("namePlaceholder")}
            className={inputClass}
          />
        </ProfileField>
        <ProfileField label={t("addressLabel")} required error={errors.address}>
          <input
            id="clinic-address"
            aria-label={t("addressLabel")}
            aria-required="true"
            aria-invalid={Boolean(errors.address)}
            autoComplete="street-address"
            maxLength={ADDRESS_MAX}
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            placeholder={t("addressPlaceholder")}
            className={inputClass}
          />
        </ProfileField>
        <ProfileField label={t("descriptionLabel")} hint={`${description.length}/${DESCRIPTION_MAX}`}>
          <textarea
            id="clinic-description"
            aria-label={t("descriptionLabel")}
            maxLength={DESCRIPTION_MAX}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder={t("descriptionPlaceholder")}
            rows={5}
            className={`${inputClass} resize-y py-3`}
          />
          <p className="mt-1.5 text-xs leading-5 text-brand-muted">{t("descriptionHint")}</p>
        </ProfileField>
      </FormCard>

      <FormCard title={t("servicesTitle")}>
        <ProfileField
          label={t("specialtiesLabel")}
          required
          hint={t("selectAll")}
          error={errors.specialties}
        >
          <div id="clinic-specialties" tabIndex={-1} className="outline-none">
            <MultiSelectPills
              options={SPECIALTY_OPTIONS}
              selected={specialties}
              onToggle={(item) => setSpecialties((current) => toggle(current, item))}
              formatLabel={(item) => tClinics(`specialty.${item}`)}
              label={t("specialtiesLabel")}
            />
          </div>
        </ProfileField>
        <ProfileField label={t("langsLabel")} hint={t("selectAll")}>
          <MultiSelectPills
            options={LANG_OPTIONS}
            selected={langs}
            onToggle={(item) => setLangs((current) => toggle(current, item))}
            formatLabel={(item) => tClinics(`lang.${item}`)}
            label={t("langsLabel")}
          />
        </ProfileField>
      </FormCard>

      <FormCard title={t("photosTitle")}>
        <PhotoPicker photos={photos} onChange={setPhotos} />
      </FormCard>

      <FormCard title={tLicenses("title")}>
        <div id="clinic-licenses">
          <p className="mb-4 text-sm leading-6 text-brand-muted">{tLicenses("text")}</p>
          <FilePicker upload={licenses} prompt={tLicenses("prompt")} />
        </div>
      </FormCard>

      {submitError && (
        <p role="alert" className="mb-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {t(`submitError.${submitError.key}`)}
          {submitError.detail && <span className="mt-1 block text-xs">{submitError.detail}</span>}
          {submitError.key === "expired" && (
            <Link href="/login" className="ml-1 font-bold underline">
              {t("submitError.logIn")}
            </Link>
          )}
        </p>
      )}

      <button type="submit" disabled={loading || uploading} className={`${primaryButton} w-full sm:w-auto`}>
        {loading
          ? t("submitting")
          : uploadingPhotos
            ? t("uploading")
            : uploading
              ? tLicenses("uploading")
              : t("submit")}
      </button>
    </form>
  );
}

const toggle = <T,>(list: T[], item: T): T[] =>
  list.includes(item) ? list.filter((value) => value !== item) : [...list, item];

type Photo = {
  id: string;
  previewUrl: string; // local blob, shown at once
  url: string | null; // the uploaded file; null while uploading
};
type PhotoErrorKey = "photosLimit" | "photosType" | "photosSize" | "photosUpload";

function PhotoPicker({
  photos,
  onChange,
}: {
  photos: Photo[];
  onChange: (update: (current: Photo[]) => Photo[]) => void;
}) {
  const t = useTranslations("clinicCreate.form");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewUrlsRef = useRef(new Set<string>());
  const [error, setError] = useState<PhotoErrorKey | null>(null);

  useEffect(() => {
    const previewUrls = previewUrlsRef.current;
    return () => previewUrls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const remove = (photo: Photo) => {
    URL.revokeObjectURL(photo.previewUrl);
    previewUrlsRef.current.delete(photo.previewUrl);
    onChange((current) => current.filter((item) => item.id !== photo.id));
  };

  const addFiles = async (files: File[]) => {
    const problem: PhotoErrorKey | null =
      photos.length + files.length > MAX_PHOTOS
        ? "photosLimit"
        : files.some((file) => !PHOTO_TYPES.includes(file.type))
          ? "photosType"
          : files.some((file) => file.size > MAX_PHOTO_BYTES)
            ? "photosSize"
            : null;
    setError(problem);
    if (problem) return;

    const added = files.map((file) => {
      const previewUrl = URL.createObjectURL(file);
      previewUrlsRef.current.add(previewUrl);
      return { file, photo: { id: previewUrl, previewUrl, url: null } as Photo };
    });
    onChange((current) => [...current, ...added.map(({ photo }) => photo)]);

    await Promise.all(
      added.map(async ({ file, photo }) => {
        try {
          const url = await uploadImageToCloudinary(file, "CLINIC_GALLERY");
          onChange((current) =>
            current.map((item) => (item.id === photo.id ? { ...item, url } : item)),
          );
        } catch {
          remove(photo);
          setError("photosUpload");
        }
      }),
    );
  };

  return (
    <div>
      <p className="mb-3 text-xs leading-5 text-brand-muted">
        {t("photosHint", { max: MAX_PHOTOS })}
      </p>
      <input
        ref={fileInputRef}
        type="file"
        accept={PHOTO_TYPES.join(",")}
        multiple
        aria-label={t("photosAdd")}
        tabIndex={-1}
        onChange={(event: ChangeEvent<HTMLInputElement>) => {
          void addFiles(Array.from(event.target.files ?? []));
          event.target.value = "";
        }}
        className="sr-only"
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {photos.map((photo) => (
          <div
            key={photo.id}
            style={{ backgroundImage: `url(${photo.previewUrl})` }}
            className="relative aspect-[4/3] overflow-hidden rounded-xl bg-brand-cream bg-cover bg-center"
          >
            {photo.url === null && (
              <span className="absolute inset-x-2 bottom-2 truncate rounded-md bg-black/55 px-2 py-1 text-[10px] text-white">
                {t("uploading")}
              </span>
            )}
            <button
              type="button"
              aria-label={t("photosRemove")}
              onClick={() => remove(photo)}
              className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-sm text-brand-ink shadow-sm transition hover:bg-red-50 hover:text-red-600"
            >
              ×
            </button>
          </div>
        ))}
        {photos.length < MAX_PHOTOS && (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex aspect-[4/3] flex-col items-center justify-center rounded-xl border border-dashed border-brand-line px-2 text-center text-sm text-brand-muted transition hover:border-brand-teal-500 hover:bg-brand-cream"
          >
            <span className="mb-1 text-2xl" aria-hidden="true">📷</span>
            {t("photosAdd")}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-600">
          {t(error, { max: MAX_PHOTOS })}
        </p>
      )}
    </div>
  );
}

function NextSteps() {
  const t = useTranslations("clinicCreate.nextSteps");
  return (
    <aside className="rounded-2xl border border-brand-line bg-brand-cream p-6">
      <h2 className="text-base font-bold text-brand-ink">{t("title")}</h2>
      <ol className="mt-4 space-y-4">
        {(["submit", "review", "live"] as const).map((step, index) => (
          <li key={step} className="flex gap-3 text-sm leading-6 text-brand-muted">
            <span
              aria-hidden="true"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-teal-700 text-xs font-bold text-white"
            >
              {index + 1}
            </span>
            {t(step)}
          </li>
        ))}
      </ol>
    </aside>
  );
}

function FormCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-6 space-y-6 rounded-2xl border border-brand-line bg-white p-5 sm:p-8">
      <h2 className="text-base font-bold text-brand-ink">{title}</h2>
      {children}
    </section>
  );
}

function Notice({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-brand-line bg-white p-6 sm:p-8">
      <h2 className="font-serif text-2xl font-semibold text-brand-teal-900">{title}</h2>
      <p className="mt-2 text-sm leading-6 text-brand-muted">{text}</p>
      <div className="mt-6 flex flex-wrap gap-3">{children}</div>
    </section>
  );
}

function Spinner() {
  return (
    <div className="flex min-h-[320px] items-center justify-center">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-brand-line border-t-brand-teal-700" />
    </div>
  );
}
