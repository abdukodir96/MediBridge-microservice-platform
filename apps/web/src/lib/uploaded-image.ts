// next/image throws for hosts missing from next.config's remotePatterns, and
// that error takes the whole page down. Uploads only ever live on Cloudinary,
// so anything else in the data is skipped instead of rendered.
const UPLOAD_HOST = "https://res.cloudinary.com/";

export const isUploadedImage = (url: string | null | undefined): url is string =>
  Boolean(url?.startsWith(UPLOAD_HOST));
