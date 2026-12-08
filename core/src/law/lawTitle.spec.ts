import { assert } from "chai";
import { citedLawTitle } from "./lawTitle.ts";

describe("Test citedLawTitle", () => {

    it("returns the 件名 of a law without a title", () => {
        assert.strictEqual(
            citedLawTitle("昭和二十二年法律第五十四号", "昭和二十二年法律第五十四号（私的独占の禁止及び公正取引の確保に関する法律）"),
            "私的独占の禁止及び公正取引の確保に関する法律",
        );
    });

    it("keeps a title including parentheses", () => {
        assert.strictEqual(
            citedLawTitle("昭和二十四年人事院規則一―二", "人事院規則一―二（用語の定義）"),
            "人事院規則一―二（用語の定義）",
        );
        assert.strictEqual(
            citedLawTitle("昭和二十五年電波監理委員会規則第十二号", "無線局（基幹放送局を除く。）の開設の根本的基準"),
            "無線局（基幹放送局を除く。）の開設の根本的基準",
        );
    });

    it("keeps an ordinary title", () => {
        assert.strictEqual(citedLawTitle("昭和二十五年法律第百三十一号", "電波法"), "電波法");
    });
});
