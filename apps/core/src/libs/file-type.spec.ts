import { detectFileKind, FileKind, safeFileName } from './file-type';

const PDF = detectFileKind(Buffer.from('%PDF-1.7\n')) as FileKind;
const JPG = detectFileKind(Buffer.from([0xff, 0xd8, 0xff, 0xe0])) as FileKind;

describe('detectFileKind', () => {
	it('goes by the content', () => {
		expect(PDF.type).toBe('application/pdf');
		expect(JPG.type).toBe('image/jpeg');
		for (const text of [
			'',
			'%PDF',
			'<html>',
			' %PDF-1.7',
			'MZ',
			'PK\x03\x04',
		]) {
			expect(detectFileKind(Buffer.from(text))).toBeUndefined();
		}
	});
});

describe('safeFileName', () => {
	it.each([
		['Blood test.pdf', 'Blood test.pdf'],
		['진단서.PDF', '진단서.pdf'],
		['진단서.pdf'.normalize('NFD'), '진단서.pdf'],
		['report.pdf.hta', 'report.pdf.hta.pdf'],
		['photo.exe', 'photo.exe.pdf'],
		['../../etc/passwd', '_.._etc_passwd.pdf'],
		['a\u202Efdp.exe', 'afdp.exe.pdf'],
		['line\r\nbreak".pdf', 'linebreak_.pdf'],
		['.pdf', 'document.pdf'],
		['...', 'document.pdf'],
		['x'.repeat(500) + '.pdf', 'x'.repeat(100) + '.pdf'],
	])('turns %j into a safe name', (name, expected) => {
		expect(safeFileName(name, PDF)).toBe(expected);
	});

	it('keeps .jpeg for a JPG', () => {
		expect(safeFileName('scan.jpeg', JPG)).toBe('scan.jpeg');
		expect(safeFileName('scan.png', JPG)).toBe('scan.png.jpg');
	});
});
