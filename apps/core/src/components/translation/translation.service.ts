import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

export type TranslatableEntityType = 'CLINIC' | 'PROCEDURE';

interface ContentTranslationDoc {
	entityType: TranslatableEntityType;
	entityId: string;
	locale: string;
	fields: Record<string, string>;
	sources?: Record<string, string>;
}

// Maps a URL locale segment (lowercase, from next-intl) to the AI service's
// language code (uppercase, matches Member.memberLang). 'en' is deliberately
// absent — translateFields() short-circuits before ever consulting this map,
// since content is always authored in English (see the class comment).
const LOCALE_TO_LANG: Record<string, string> = { zh: 'ZH', ko: 'KO', ja: 'JA' };

@Injectable()
export class TranslationService {
	constructor(
		@InjectModel('ContentTranslation')
		private readonly translationModel: Model<ContentTranslationDoc>,
	) {}

	// Translates a set of fields for one entity into one locale, cached after
	// the first successful call. Source language is always assumed English —
	// clinics/procedures are only ever authored in English today (no i18n
	// input UI exists for clinic owners), so there's no real "which language
	// is this in" question to ask.
	//
	// Cached per field, not per entity: a list page asks only for clinicName
	// while the profile page asks for clinicName + clinicDesc, so one caller's
	// result must never be taken as the complete set for another.
	//
	// Fail-open per field: if the AI service is down/misconfigured/errors,
	// that field falls back to its original English text rather than
	// blocking the page — same philosophy as chat translation. Only fields
	// that really were translated are cached, so a transient outage doesn't
	// freeze a page in English forever; the next request just retries.
	public async translateFields(
		entityType: TranslatableEntityType,
		entityId: string,
		locale: string,
		fields: Record<string, string>,
	): Promise<Record<string, string>> {
		// hasOwn: `locale` is client input, and "constructor" etc. exist on
		// every object
		if (!Object.hasOwn(LOCALE_TO_LANG, locale)) return fields;
		const targetLang = LOCALE_TO_LANG[locale];

		const cached = await this.translationModel.findOne({ entityType, entityId, locale }).exec();

		const translated: Record<string, string> = {};
		const fresh: Record<string, string> = {};

		for (const [key, text] of Object.entries(fields)) {
			if (!text) {
				translated[key] = text;
				continue;
			}
			if (cached?.fields?.[key] && cached.sources?.[key] === text) {
				translated[key] = cached.fields[key];
				continue;
			}
			const result = await this.callAiTranslate(text, 'EN', targetLang);
			translated[key] = result ?? text;
			if (result) {
				fresh[`fields.${key}`] = result;
				fresh[`sources.${key}`] = text;
			}
		}

		if (Object.keys(fresh).length > 0) {
			await this.translationModel
				.findOneAndUpdate(
					{ entityType, entityId, locale },
					{ $set: fresh },
					{ upsert: true },
				)
				.exec();
		}

		return translated;
	}

	private async callAiTranslate(
		text: string,
		sourceLang: string,
		targetLang: string,
	): Promise<string | null> {
		try {
			const aiUrl = process.env.AI_SERVICE_URL || 'http://localhost:8000';
			const res = await fetch(`${aiUrl}/translate`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ text, sourceLang, targetLang }),
				signal: AbortSignal.timeout(10_000),
			});
			if (!res.ok) return null;
			const data = (await res.json()) as { translatedText?: string };
			return data.translatedText ?? null;
		} catch {
			return null;
		}
	}
}
