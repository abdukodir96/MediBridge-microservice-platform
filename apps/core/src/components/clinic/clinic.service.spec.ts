import { ClinicService } from './clinic.service';

const OWNER = 'a'.repeat(24) as never;
const INPUT = { clinicName: 'Test', clinicAddress: 'Seoul', clinicSpecialties: [] };

describe('ClinicService.createClinic', () => {
	const findOne = jest.fn();
	const create = jest.fn();
	const files = { attach: jest.fn(), detach: jest.fn() };
	const service = new ClinicService(
		{ findOne: () => ({ exec: findOne }), create } as never,
		{} as never,
		{} as never,
		files as never,
	);

	beforeEach(() => {
		jest.resetAllMocks();
		jest.spyOn(console, 'log').mockImplementation();
	});

	it('always takes the owner from the token', async () => {
		const input = { ...INPUT, clinicOwnerId: 'b'.repeat(24) };
		await service.createClinic(OWNER, input);
		expect(create).toHaveBeenCalledWith(
			expect.objectContaining({ clinicOwnerId: OWNER }),
		);
	});

	it('refuses a second clinic for the same owner', async () => {
		findOne.mockResolvedValue({ _id: 'clinic' });
		await expect(service.createClinic(OWNER, INPUT)).rejects.toThrow(
			'You already have a clinic registered',
		);
		expect(create).not.toHaveBeenCalled();
	});

	// Two simultaneous requests both pass the check above; the unique index
	// refuses the slower one
	it('says the same when a simultaneous request won', async () => {
		create.mockRejectedValue({ code: 11000, message: 'E11000 duplicate key' });
		await expect(service.createClinic(OWNER, INPUT)).rejects.toThrow(
			'You already have a clinic registered',
		);
		expect(files.detach).toHaveBeenCalled(); // the licenses can be used again
	});
});
