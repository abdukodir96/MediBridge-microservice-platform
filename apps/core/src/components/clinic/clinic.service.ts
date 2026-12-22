import {
	Injectable,
	BadRequestException,
	NotFoundException,
	ForbiddenException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, ObjectId, Types, isValidObjectId } from 'mongoose';
import { Clinic, Clinics, ClinicStatusCounts } from '../../libs/dto/clinic/clinic';
import { Procedure } from '../../libs/dto/procedure/procedure';
import {
	ClinicInput,
	CreateClinicInput,
	ClinicsInquiry,
	ClinicsAdminInquiry,
} from '../../libs/dto/clinic/clinic.input';
import { ClinicStatus, ClinicSort } from '../../libs/enums/clinic.enum';
import { FilePurpose } from '../../libs/enums/file.enum';
import { FileService } from '../file/file.service';
import { TranslationService } from '../translation/translation.service';

// Escapes regex special characters so user search input is matched literally,
// not interpreted as a regex pattern (prevents ReDoS / regex injection)
const escapeRegex = (text: string): string =>
	text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const assertValidObjectId = (id: ObjectId | string): void => {
	if (!isValidObjectId(id)) {
		throw new BadRequestException('Invalid clinic id');
	}
};

const assertPriceRange = (min?: number, max?: number): void => {
	if (min != null && max != null && max < min) {
		throw new BadRequestException('priceMax cannot be lower than priceMin');
	}
};

// Sort key per ClinicSort option. PRICE_LOW/PRICE_HIGH sort by the clinic's
// cheapest procedure (startingPrice), computed via $lookup — see getClinics.
// Every entry ends with `_id: 1` as a tiebreaker: without one, documents that
// tie on the primary key (e.g. many clinics sharing clinicRating: 4.9) have
// no guaranteed relative order across separate paginated queries, so the
// same clinic can reappear on multiple pages or vanish between them.
const SORT_MAP: Record<ClinicSort, Record<string, 1 | -1>> = {
	[ClinicSort.TOP_RATED]: { clinicRating: -1, _id: 1 },
	[ClinicSort.MOST_REVIEWED]: { clinicReviewCount: -1, _id: 1 },
	[ClinicSort.PRICE_LOW]: { startingPrice: 1, _id: 1 },
	[ClinicSort.PRICE_HIGH]: { startingPrice: -1, _id: 1 },
};

@Injectable()
export class ClinicService {
	constructor(
		@InjectModel('Clinic') private readonly clinicModel: Model<Clinic>,
		@InjectModel('Procedure') private readonly procedureModel: Model<Procedure>,
		private readonly translationService: TranslationService,
		private readonly fileService: FileService,
	) {}

	// CLINIC role — creates a new clinic (starts in PENDING)
	public async createClinic(
		ownerId: ObjectId,
		{ clinicLicenseIds = [], ...input }: CreateClinicInput,
	): Promise<Clinic> {
		// One clinic per owner — enforced at creation so the ambiguity (which
		// one does getMyClinic return?) can't arise in the first place, rather
		// than picking a tiebreaker after the fact.
		const existing = await this.clinicModel.findOne({ clinicOwnerId: ownerId }).exec();
		if (existing) {
			throw new BadRequestException('You already have a clinic registered');
		}

		const clinicId = new Types.ObjectId() as unknown as ObjectId;
		await this.fileService.attach(
			ownerId,
			FilePurpose.CLINIC_LICENSE,
			clinicLicenseIds,
			{ fileClinicId: clinicId },
		);

		try {
			const result = await this.clinicModel.create({
				...input,
				_id: clinicId,
				clinicOwnerId: ownerId,
			});
			return result;
		} catch (err) {
			const error = err as { message?: string; code?: number };
			console.log('Error, createClinic:', error.message);
			await this.fileService.detach({ fileClinicId: clinicId });
			// Duplicate key: a simultaneous request created the clinic first
			if (error.code === 11000) {
				throw new BadRequestException('You already have a clinic registered');
			}
			throw new BadRequestException('Failed to create clinic');
		}
	}

	// Patient — views a single clinic (VERIFIED only). `locale` is optional
	// and additive: omitted or 'en' returns the clinic exactly as authored;
	// any other supported locale swaps clinicName/clinicDesc for a cached
	// (or freshly AI-translated) version — see TranslationService for the
	// fail-open/caching behavior. The GraphQL shape never changes, only the
	// string values do.
	public async getClinic(clinicId: ObjectId, locale?: string): Promise<Clinic> {
		assertValidObjectId(clinicId);
		const clinic = await this.clinicModel
			.findOne({ _id: clinicId, clinicStatus: ClinicStatus.VERIFIED })
			.exec();
		if (!clinic) throw new NotFoundException('Clinic not found');

		if (locale) {
			const translated = await this.translationService.translateFields(
				'CLINIC',
				String(clinic._id),
				locale,
				{ clinicName: clinic.clinicName, clinicDesc: clinic.clinicDesc },
			);
			clinic.clinicName = translated.clinicName;
			clinic.clinicDesc = translated.clinicDesc;
		}

		return clinic;
	}

	// For a booking's own patient/clinic: no VERIFIED filter. With it, one
	// suspended clinic made the patient's whole bookings list fail to load.
	public async getBookedClinic(clinicId: ObjectId): Promise<Clinic> {
		const clinic = await this.clinicModel.findById(clinicId).exec();
		if (!clinic) throw new NotFoundException('Clinic not found');
		return clinic;
	}

	// CLINIC role — finds its own clinic (via token)
	//
	// No status filter here (unlike getClinic) — deliberately. The owner must
	// be able to see its own PENDING clinic too (e.g. to show a "not verified
	// yet" banner). VERIFIED-only filtering is a patient-facing visibility
	// rule (getClinic/getClinics), not an ownership rule.
	public async getMyClinic(ownerId: ObjectId): Promise<Clinic> {
		const clinic = await this.clinicModel
			.findOne({ clinicOwnerId: ownerId })
			.exec();
		if (!clinic) {
			throw new NotFoundException('You have not created a clinic yet');
		}
		return clinic;
	}

	// Patient — searches clinics (filter + sort + pagination, VERIFIED only).
	// Price filter/sort reach across into Procedure via $lookup, since price
	// lives on Procedure, not Clinic — a clinic matches the price window if at
	// least one of its procedures overlaps [priceMin, priceMax].
	public async getClinics(input: ClinicsInquiry, locale?: string): Promise<Clinics> {
		const {
			specialties,
			langs,
			text,
			locations,
			priceMin,
			priceMax,
			sort = ClinicSort.TOP_RATED,
			page = 1,
			limit = 10,
		} = input;

		assertPriceRange(priceMin, priceMax);

		// Filter — only approved clinics
		const match: any = { clinicStatus: ClinicStatus.VERIFIED };
		if (specialties?.length) match.clinicSpecialties = { $in: specialties };
		if (langs?.length) match.clinicLangs = { $in: langs };
		if (text) match.clinicName = { $regex: escapeRegex(text), $options: 'i' };
		if (locations?.length) {
			// OR across the selected districts — a clinic matches if its address
			// contains any one of them.
			const pattern = locations.map(escapeRegex).join('|');
			match.clinicAddress = { $regex: pattern, $options: 'i' };
		}

		const skip = (page - 1) * limit;

		const pipeline: any[] = [
			{ $match: match },
			// Every card in the list shows a "from $X" price, so this join always
			// runs (unlike an earlier version that only joined when a price
			// filter/sort was requested). Only procedurePriceMin/Max are
			// projected — the rest of each Procedure doc isn't needed here.
			{
				$lookup: {
					from: this.procedureModel.collection.name,
					let: { clinicId: '$_id' },
					pipeline: [
						{
							$match: {
								$expr: { $eq: ['$procedureClinicId', '$$clinicId'] },
								procedureDeletedAt: null,
							},
						},
						{ $project: { _id: 0, procedurePriceMin: 1, procedurePriceMax: 1 } },
					],
					as: 'procedures',
				},
			},
		];

		if (priceMin != null || priceMax != null) {
			// Overlap with the requested [priceMin, priceMax] window — a clinic
			// qualifies if any single procedure overlaps it.
			pipeline.push({
				$match: {
					procedures: {
						$elemMatch: {
							...(priceMin != null ? { procedurePriceMax: { $gte: priceMin } } : {}),
							...(priceMax != null ? { procedurePriceMin: { $lte: priceMax } } : {}),
						},
					},
				},
			});
		}

		pipeline.push({
			$addFields: { startingPrice: { $min: '$procedures.procedurePriceMin' } },
		});

		const [list, countResult] = await Promise.all([
			this.clinicModel
				.aggregate([
					...pipeline,
					{ $sort: SORT_MAP[sort] },
					{ $skip: skip },
					{ $limit: limit },
					{ $unset: 'procedures' },
				])
				.exec(),
			this.clinicModel.aggregate([...pipeline, { $count: 'total' }]).exec(),
		]);

		// Only clinicName is shown on a list card (no description) — translate
		// just that one field per clinic. Sequential, not batched: fine for a
		// page of 6-10 clinics; see README for the batch-endpoint follow-up.
		if (locale) {
			for (const clinic of list) {
				const translated = await this.translationService.translateFields(
					'CLINIC',
					String(clinic._id),
					locale,
					{ clinicName: clinic.clinicName },
				);
				clinic.clinicName = translated.clinicName;
			}
		}

		return { list, total: countResult[0]?.total ?? 0 };
	}

	// ADMIN — the review queue / all-clinics table (no VERIFIED filter,
	// optional status filter for the Pending/Verified/Suspended tabs)
	public async getClinicsForAdmin(input: ClinicsAdminInquiry): Promise<Clinics> {
		const { status, page = 1, limit = 20 } = input;

		const match: Record<string, unknown> = {};
		if (status) match.clinicStatus = status;

		const skip = (page - 1) * limit;
		const [list, total] = await Promise.all([
			this.clinicModel
				.find(match)
				.sort({ createdAt: -1, _id: 1 })
				.skip(skip)
				.limit(limit)
				.exec(),
			this.clinicModel.countDocuments(match),
		]);

		return { list, total };
	}

	// ADMIN — dashboard tile counts
	public async getClinicStatusCounts(): Promise<ClinicStatusCounts> {
		const [pending, verified, suspended, total] = await Promise.all([
			this.clinicModel.countDocuments({ clinicStatus: ClinicStatus.PENDING }),
			this.clinicModel.countDocuments({ clinicStatus: ClinicStatus.VERIFIED }),
			this.clinicModel.countDocuments({ clinicStatus: ClinicStatus.SUSPENDED }),
			this.clinicModel.countDocuments({}),
		]);
		return { pending, verified, suspended, total };
	}

	// ADMIN — changes a clinic's status (approve / suspend)
	public async updateClinicStatus(
		clinicId: ObjectId,
		status: ClinicStatus,
	): Promise<Clinic> {
		assertValidObjectId(clinicId);
		const result = await this.clinicModel
			.findByIdAndUpdate(clinicId, { clinicStatus: status }, { new: true })
			.exec();
		if (!result) throw new NotFoundException('Clinic not found');
		return result;
	}

	// CLINIC role — updates its own clinic (owner only)
	public async updateClinic(
		ownerId: ObjectId,
		clinicId: ObjectId,
		input: Partial<ClinicInput>,
	): Promise<Clinic> {
		assertValidObjectId(clinicId);
		const result = await this.clinicModel
			.findOneAndUpdate(
				{ _id: clinicId, clinicOwnerId: ownerId }, // only its own clinic
				input,
				{ new: true, runValidators: true },
			)
			.exec();
		if (!result) {
			throw new ForbiddenException('Clinic not found or not owned by you');
		}
		return result;
	}
}
