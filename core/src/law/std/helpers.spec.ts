import { assert } from "chai";
import { parseAppdxItemName } from "./helpers.ts";

describe("Test parseAppdxItemName", () => {

    it("splits the name into the guessed tag and the number part", () => {
        assert.deepStrictEqual(parseAppdxItemName("別表第一"), { tag: "AppdxTable", numName: "第一" });
        assert.deepStrictEqual(parseAppdxItemName("別表"), { tag: "AppdxTable", numName: "" });
        assert.deepStrictEqual(parseAppdxItemName("別記様式第六"), { tag: "AppdxStyle", numName: "第六" });
        assert.deepStrictEqual(parseAppdxItemName("様式第一号"), { tag: "AppdxStyle", numName: "第一号" });
        assert.deepStrictEqual(parseAppdxItemName("別記第二"), { tag: "AppdxNote", numName: "第二" });
        assert.deepStrictEqual(parseAppdxItemName("別図第一"), { tag: "AppdxFig", numName: "第一" });
    });

    it("parses a name with the number first (e.g. \"第一号様式\")", () => {
        assert.deepStrictEqual(parseAppdxItemName("第一号様式"), { tag: "AppdxStyle", numName: "第一号" });
        assert.deepStrictEqual(parseAppdxItemName("第三号の二様式"), { tag: "AppdxStyle", numName: "第三号の二" });
        assert.deepStrictEqual(parseAppdxItemName("第一号様式の二"), { tag: "AppdxStyle", numName: "第一号の二" });
        assert.deepStrictEqual(parseAppdxItemName("第２号書式"), { tag: "AppdxFormat", numName: "第２号" });
        assert.deepStrictEqual(parseAppdxItemName("別紙書式第一"), { tag: "AppdxFormat", numName: "第一" });
        assert.isNull(parseAppdxItemName("第一号"));
    });

    it("uses the tag in the supplementary provision for a name with \"附則\"", () => {
        assert.deepStrictEqual(parseAppdxItemName("附則別表第二"), { tag: "SupplProvisionAppdxTable", numName: "第二" });
        assert.deepStrictEqual(parseAppdxItemName("附則様式第一"), { tag: "SupplProvisionAppdxStyle", numName: "第一" });
        // There is no SupplProvisionAppdxNote.
        assert.deepStrictEqual(parseAppdxItemName("附則別記第一"), { tag: null, numName: "第一" });
    });

    it("returns null for an unknown or ambiguous prefix", () => {
        assert.isNull(parseAppdxItemName("付録第一"));
    });
});
