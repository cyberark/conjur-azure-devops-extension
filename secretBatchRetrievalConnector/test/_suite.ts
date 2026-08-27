import * as path from "path";
import * as assert from "assert";
import { MockTestRunner } from "azure-pipelines-task-lib/mock-test";

describe("Fetch secret", () => {
	before(() => {

	});

	after(() => {

	});

	it("should succeed with valid inputs", async () => {
		let testPath = path.join(__dirname, "success.js");
		const runner: MockTestRunner = new MockTestRunner(testPath);
		await runner.runAsync();
		console.log(runner.stdout);
		assert.ok(runner.stdout.indexOf("SECRET_WITH_SLASHES") >= 0, "should display the secret");
	});

	it("should fail with incorrect endpoint input", async () => {
		let testPath = path.join(__dirname, "failure.js");
		const runner: MockTestRunner = new MockTestRunner(testPath);
		await runner.runAsync();
		console.log(runner.stdout);
		console.log("printv:: ", runner.errorIssues);
		assert.ok(runner.stdout.indexOf("SECRET_WITH_SLASHES") == -1, "should not display the secret");
	});

	it("should fail with incorrect secret variables", async () => {
		let testPath = path.join(__dirname, "invalid_var.js");
		const runner: MockTestRunner = new MockTestRunner(testPath);
		await runner.runAsync();
		console.log(runner.stdout);
		console.log("printv:: ", runner.errorIssues);
		assert.ok(runner.errorIssues.length > 0, "should not display the secret as invalid secret variables");
	});

	it("should skip comment lines, blank lines, and document separators in secrets.yml", async () => {
		let testPath = path.join(__dirname, "comment_support.js");
		const runner: MockTestRunner = new MockTestRunner(testPath);
		await runner.runAsync();
		console.log(runner.stdout);
		console.log("printv:: ", runner.errorIssues);
		// Parsing must succeed past comments — the only failure should be
		// a network error reaching the fake localhost endpoint, not a format error.
		assert.ok(
			!runner.errorIssues.some(issue => issue.includes("Secret path not found in required format")),
			"should not fail with a parsing error caused by comment lines or blank lines"
		);
	});

    it("should fail cert auth when client certificate and key are missing", async () => {
        let testPath = path.join(__dirname, "cert_failure_missing_cert.js");
        const runner: MockTestRunner = new MockTestRunner(testPath);
        await runner.runAsync();
        console.log(runner.stdout);
        console.log("printv:: ", runner.errorIssues);
        assert.ok(runner.failed, "should fail when client certificate is missing");
        assert.ok(
            runner.errorIssues.some(issue => issue.includes("Client certificate and key are required")) ||
            runner.stdout.includes("Client certificate and key are required"),
            "should report missing client certificate error"
        );
    });

    it("should fail cert auth with invalid certificate and unreachable endpoint", async () => {
        let testPath = path.join(__dirname, "cert_failure_bad_endpoint.js");
        const runner: MockTestRunner = new MockTestRunner(testPath);
        await runner.runAsync();
        console.log(runner.stdout);
        console.log("printv:: ", runner.errorIssues);
        assert.ok(runner.failed, "should fail when cert is invalid or endpoint is unreachable");
    });

	it("should register secrets for masking before setting variables", async () => {
		const testPath = path.join(__dirname, "success.js");
		const runner: MockTestRunner = new MockTestRunner(testPath);
		await runner.runAsync();
		console.log(runner.stdout);
		console.log("printv:: ", runner.errorIssues);

		const maskPlain = "##vso[task.setsecret]SECRETXcLhn23MJcimV";
		const maskNestedJson = "##vso[task.setsecret]{\"nested\":\"nested-secret-value\"}";
		const setVarPlain = "##vso[task.setvariable variable=SECRET;";
		const setVarNested = "##vso[task.setvariable variable=JSON_SECRET;";

		assert.ok(runner.succeeded, "masking scenario should succeed");
		const plainMaskIndex = runner.stdout.indexOf(maskPlain);
		const plainVarIndex = runner.stdout.indexOf(setVarPlain);
		const nestedMaskIndex = runner.stdout.indexOf(maskNestedJson);
		const nestedVarIndex = runner.stdout.indexOf(setVarNested);

		assert.ok(plainVarIndex >= 0, "should expose plain secret as pipeline variable");
		assert.ok(nestedVarIndex >= 0, "should expose JSON secret as pipeline variable");
		assert.ok(plainMaskIndex < plainVarIndex, "plain secret must be masked before setting variable");
		assert.ok(nestedMaskIndex < nestedVarIndex, "JSON secret must be masked before setting variable");
	});
})