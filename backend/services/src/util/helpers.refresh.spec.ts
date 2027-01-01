import { Logger } from "@nestjs/common";
import { HelperService } from "./helpers.service";

describe("HelperService.refreshMaterializedViews", () => {
	const helper = new HelperService(undefined, undefined);
	const failing = (queryRunner?: { isTransactionActive: boolean }) =>
		({ queryRunner, query: jest.fn().mockRejectedValue(new Error("view busy")) }) as any;

	it("only logs a failure after the commit, so the save is not reported as failed", async () => {
		const log = jest.spyOn(Logger, "error").mockImplementation(() => undefined);

		await expect(helper.refreshMaterializedViews(failing())).resolves.toBeUndefined();

		expect(log).toHaveBeenCalled();
		log.mockRestore();
	});

	it("throws inside a transaction, so the save is rolled back", async () => {
		await expect(
			helper.refreshMaterializedViews(failing({ isTransactionActive: true }))
		).rejects.toThrow("view busy");
	});
});
