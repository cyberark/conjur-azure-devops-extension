import * as path from "path";
import * as assert from "assert";
import { MockTestRunner } from "azure-pipelines-task-lib/mock-test";

describe("Fetch secret", () => {
    before(() => {

    });

    after(() => {

    });

    // it("should succeed with valid inputs", async () => {
    //     let testPath = path.join(__dirname, "success.js");
    //     const runner: MockTestRunner = new MockTestRunner(testPath);
    //     await runner.runAsync();
    //     console.log(runner.stdout);
    //     assert.ok(runner.stdout.indexOf("SECRET_WITH_SLASHES") >= 0, "should display the secret");
    // });

    // it("should fail with incorrect endpoint input", async () => {
    //     let testPath = path.join(__dirname, "failure.js");
    //     const runner: MockTestRunner = new MockTestRunner(testPath);
    //     await runner.runAsync();
    //     console.log(runner.stdout);
    //     console.log("printv:: ", runner.errorIssues);
    //     assert.ok(runner.stdout.indexOf("SECRET_WITH_SLASHES") == -1, "should not display the secret");
    // });

    // it("should fail with incorrect secret variables", async () => {
    //     let testPath = path.join(__dirname, "invalid_var.js");
    //     const runner: MockTestRunner = new MockTestRunner(testPath);
    //     await runner.runAsync();
    //     console.log(runner.stdout);
    //     console.log("printv:: ", runner.errorIssues);
    //     assert.ok(runner.errorIssues.length > 0, "should not display the secret as invalid secret variables");
    // });

    it("should register secrets for masking before setting variables", async () => {
        const testPath = path.join(__dirname, "masking.js");
        const runner: MockTestRunner = new MockTestRunner(testPath);
        await runner.runAsync();

        const maskPlain = "##vso[task.setsecret]plain-secret-value";
        const maskNestedJson = "##vso[task.setsecret]{\"nested\":\"nested-secret-value\"}";
        const maskNestedLeaf = "##vso[task.setsecret]nested-secret-value";
        const setVarPlain = "##vso[task.setvariable variable=PLAIN_SECRET;";
        const setVarNested = "##vso[task.setvariable variable=NESTED_SECRET;";
        
        console.log("=".repeat(20) + " STDOUT " + "=".repeat(20));
        console.log(runner.stderr);
        console.log(runner.stdout);
        console.log("=".repeat(50));

        assert.ok(runner.succeeded, "masking scenario should succeed");
        assert.ok(runner.stdout.indexOf(maskPlain) >= 0, "should register plain secret for masking");
        assert.ok(runner.stdout.indexOf(maskNestedJson) >= 0, "should register JSON secret for masking");
        assert.ok(runner.stdout.indexOf(maskNestedLeaf) >= 0, "should register nested JSON values for masking");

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