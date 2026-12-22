export interface FileKind {
	type: string;
	extensions: string[]; // the first one is used for new names
	signature: Buffer;
}

const KINDS: FileKind[] = [
	{
		type: 'application/pdf',
		extensions: ['pdf'],
		signature: Buffer.from('%PDF-'),
	},
	{
		type: 'image/jpeg',
		extensions: ['jpg', 'jpeg'],
		signature: Buffer.from([0xff, 0xd8, 0xff]),
	},
	{
		type: 'image/png',
		extensions: ['png'],
		signature: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
	},
];

const MAX_NAME_LENGTH = 100;

// Goes by the first bytes. The name and the type a browser sends along are
// chosen by whoever uploads.
export const detectFileKind = (content: Buffer): FileKind | undefined =>
	KINDS.find(({ signature }) =>
		content.subarray(0, signature.length).equals(signature),
	);

// The name the file is saved under on someone else's computer. Its extension
// always matches the content: "report.pdf.hta" would run there when opened,
// so it becomes "report.pdf.hta.pdf".
export const safeFileName = (name: string, kind: FileKind): string => {
	const cleaned = name
		.normalize('NFC') // macOS sends Korean split into single letters
		.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '') // invisible ones, e.g. to reverse text
		.replace(/[\\/:*?"<>|]/g, '_')
		.trim();
	const dot = cleaned.lastIndexOf('.');
	const extension = cleaned.slice(dot + 1).toLowerCase();
	const known = dot >= 0 && kind.extensions.includes(extension);
	const base = known ? cleaned.slice(0, dot) : cleaned;
	const shortened = [...base]
		.slice(0, MAX_NAME_LENGTH)
		.join('')
		.replace(/^[.\s]+|[.\s]+$/g, '');
	return `${shortened || 'document'}.${known ? extension : kind.extensions[0]}`;
};
