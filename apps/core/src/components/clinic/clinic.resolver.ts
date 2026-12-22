import { ForbiddenException, UseGuards } from '@nestjs/common';
import { Args, Mutation, Query, ResolveField, Parent, Resolver } from '@nestjs/graphql';
import type { ObjectId } from 'mongoose';
import { ClinicService } from './clinic.service';
import { Clinic, Clinics, ClinicStatusCounts } from '../../libs/dto/clinic/clinic';
import {
	ClinicInput,
	CreateClinicInput,
	ClinicsInquiry,
	ClinicsAdminInquiry,
} from '../../libs/dto/clinic/clinic.input';
import { ClinicStatus } from '../../libs/enums/clinic.enum';
import { RolesGuard } from '../../libs/auth/guards/roles.guard';
import { EmailVerifiedGuard } from '../../libs/auth/guards/email-verified.guard';
import { Roles } from '../../libs/auth/decorators/roles.decorator';
import { AuthMember } from '../../libs/auth/decorators/auth-member.decorator';
import { MemberType } from '../../libs/enums/member.enum';
import { MemberService } from '../member/member.service';
import { Member } from '../../libs/dto/member/member';

@Resolver(() => Clinic)
export class ClinicResolver {
	constructor(
		private readonly clinicService: ClinicService,
		private readonly memberService: MemberService,
	) {}

	// CLINIC role — creates a clinic
	@Roles(MemberType.CLINIC)
	@UseGuards(RolesGuard, EmailVerifiedGuard)
	@Mutation(() => Clinic)
	public async createClinic(
		@Args('input') input: CreateClinicInput,
		@AuthMember('_id') ownerId: ObjectId,
	): Promise<Clinic> {
		console.log('Mutation: createClinic');
		return await this.clinicService.createClinic(ownerId, input);
	}

	// Anyone — searches clinics (public). `locale`: optional, additive —
	// see ClinicService.getClinics for what it does.
	@Query(() => Clinics)
	public async getClinics(
		@Args('input') input: ClinicsInquiry,
		@Args('locale', { nullable: true }) locale?: string,
	): Promise<Clinics> {
		console.log('Query: getClinics');
		return await this.clinicService.getClinics(input, locale);
	}

	// Anyone — views a single clinic (public)
	@Query(() => Clinic)
	public async getClinic(
		@Args('clinicId') clinicId: string,
		@Args('locale', { nullable: true }) locale?: string,
	): Promise<Clinic> {
		console.log('Query: getClinic');
		return await this.clinicService.getClinic(clinicId as unknown as ObjectId, locale);
	}

	// CLINIC role — which clinic is "mine" (via token, no args)
	@Roles(MemberType.CLINIC)
	@UseGuards(RolesGuard)
	@Query(() => Clinic)
	public async getMyClinic(
		@AuthMember('_id') ownerId: ObjectId,
	): Promise<Clinic> {
		console.log('Query: getMyClinic');
		return await this.clinicService.getMyClinic(ownerId);
	}

	// CLINIC role — updates its own clinic
	@Roles(MemberType.CLINIC)
	@UseGuards(RolesGuard)
	@Mutation(() => Clinic)
	public async updateClinic(
		@Args('clinicId') clinicId: string,
		@Args('input') input: ClinicInput,
		@AuthMember('_id') ownerId: ObjectId,
	): Promise<Clinic> {
		console.log('Mutation: updateClinic');
		return await this.clinicService.updateClinic(
			ownerId,
			clinicId as unknown as ObjectId,
			input,
		);
	}

	// ADMIN — approves / suspends a clinic
	@Roles(MemberType.ADMIN)
	@UseGuards(RolesGuard)
	@Mutation(() => Clinic)
	public async updateClinicStatus(
		@Args('clinicId') clinicId: string,
		@Args('status', { type: () => ClinicStatus }) status: ClinicStatus,
	): Promise<Clinic> {
		console.log('Mutation: updateClinicStatus');
		return await this.clinicService.updateClinicStatus(
			clinicId as unknown as ObjectId,
			status,
		);
	}

	// ADMIN — the review queue / all-clinics table
	@Roles(MemberType.ADMIN)
	@UseGuards(RolesGuard)
	@Query(() => Clinics)
	public async getClinicsForAdmin(
		@Args('input') input: ClinicsAdminInquiry,
	): Promise<Clinics> {
		console.log('Query: getClinicsForAdmin');
		return await this.clinicService.getClinicsForAdmin(input);
	}

	// ADMIN — dashboard tile counts
	@Roles(MemberType.ADMIN)
	@UseGuards(RolesGuard)
	@Query(() => ClinicStatusCounts)
	public async getClinicStatusCounts(): Promise<ClinicStatusCounts> {
		console.log('Query: getClinicStatusCounts');
		return await this.clinicService.getClinicStatusCounts();
	}

	// The owner's email and phone are for admins and the owner only. getClinic/
	// getClinics are public, and guards don't run on field resolvers, so the
	// check lives here: authMember is only set when a guard verified a token.
	@ResolveField('owner', () => Member)
	async resolveOwner(
		@Parent() clinic: Clinic,
		@AuthMember() authMember?: Member,
	): Promise<Member> {
		const isAdmin = authMember?.memberType === MemberType.ADMIN;
		const isOwner =
			!!authMember && String(authMember._id) === String(clinic.clinicOwnerId);
		if (!isAdmin && !isOwner) {
			throw new ForbiddenException('Clinic owner details are not public');
		}
		return this.memberService.getMember(clinic.clinicOwnerId as unknown as ObjectId);
	}
}
