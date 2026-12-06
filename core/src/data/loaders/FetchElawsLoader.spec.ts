import { assert } from "chai";
import { zipSync, strToU8 } from "fflate";
import { fetchLawData, shouldFetchAllAtOnce } from "./FetchElawsLoader.ts";
import type { PictDownloadProgress } from "./common.ts";

const lawRevisionID = "360M50001000025_20261101_508M60000008120";
const files: Record<string, string> = {
    "./pict/A.pdf": "%PDF-A",
    "./pict/B.pdf": "%PDF-B",
    "./pict/C.jpg": "JPEG-C",
    "./pict/D.png": "PNG-D",
};

const zipAll = () => zipSync(Object.fromEntries(Object.entries(files).map(([src, content]) => [src.replace(/^\.\//, ""), strToU8(content)])));

const base64 = (buf: Uint8Array) => btoa(buf.reduce((s, c) => s + String.fromCharCode(c), ""));

const lawDataResponse = (includeAttachedFileContent: boolean) => ({
    law_info: { law_id: "360M50001000025" },
    revision_info: { law_revision_id: lawRevisionID },
    law_full_text: base64(strToU8("<Law/>")),
    attached_files_info: {
        attached_files: Object.keys(files).map(src => ({ law_revision_id: lawRevisionID, src })),
        ...(includeAttachedFileContent ? {
            image_data: base64(zipAll()),
        } : {}),
    },
});

const withStubbedFetch = async (test: (requests: URL[]) => Promise<void>) => {
    const origFetch = globalThis.fetch;
    const requests: URL[] = [];
    globalThis.fetch = (async (input: Request) => {
        const url = new URL(input.url);
        requests.push(url);
        if (url.pathname.startsWith("/api/2/law_data/")) {
            const include = url.searchParams.get("include_attached_file_content") === "true";
            return new Response(JSON.stringify(lawDataResponse(include)), { headers: { "Content-Type": "application/json" } });
        } else if (url.pathname === `/api/2/attachment/${lawRevisionID}` && !url.searchParams.has("src")) {
            const zip = zipAll();
            return new Response(zip, { headers: { "Content-Type": "application/octet-stream", "Content-Length": String(zip.byteLength) } });
        } else if (url.pathname === `/api/2/attachment/${lawRevisionID}`) {
            const content = files[url.searchParams.get("src") ?? ""];
            return content
                ? new Response(strToU8(content), { headers: { "Content-Type": "application/octet-stream" } })
                : new Response(JSON.stringify({ code: "404" }), { status: 404 });
        }
        throw new Error(`Unexpected request: ${url}`);
    }) as typeof fetch;
    try {
        await test(requests);
    } finally {
        globalThis.fetch = origFetch;
    }
};

const decode = (buf: ArrayBuffer | undefined) => buf && new TextDecoder().decode(buf);

describe("Test ElawsLawData lazy attached files", () => {

    it("Does not download attached files when opening a law, and fetches each file on demand with cache", async () => {
        await withStubbedFetch(async requests => {
            const lawData = await fetchLawData("360M50001000025");
            assert.deepStrictEqual(requests.map(r => r.searchParams.get("include_attached_file_content")), ["false"]);
            assert.deepStrictEqual(lawData.attachedFileSrcs, Object.keys(files));

            const blob = await lawData.getPictBlob("./pict/C.jpg");
            assert.deepStrictEqual({ ...blob, buf: decode(blob?.buf) }, { buf: "JPEG-C", type: "image/jpeg" });
            assert.strictEqual(requests.length, 2);
            assert.strictEqual(requests[1].searchParams.get("src"), "./pict/C.jpg");

            await lawData.getPictBlob("./pict/C.jpg");
            assert.strictEqual(requests.length, 2, "The second request for the same file must hit the cache.");

            const url = await lawData.getPictFileOrBlobURL("./pict/A.pdf");
            assert.deepStrictEqual(url, { url: `data:application/pdf;base64,${btoa("%PDF-A")}`, type: "application/pdf" });
        });
    });

    it("Does not request a file that is not in the attached file list", async () => {
        await withStubbedFetch(async requests => {
            const lawData = await fetchLawData("360M50001000025");
            assert.isNull(await lawData.getPictBlob("./pict/NOT_EXIST.pdf"));
            assert.strictEqual(requests.length, 1);
        });
    });

    it("Fetches each file when not many of the attached files are needed", async () => {
        await withStubbedFetch(async requests => {
            const lawData = await fetchLawData("360M50001000025");
            await lawData.getPictBlob("./pict/A.pdf");
            const progress: PictDownloadProgress[] = [];
            const blobs = await lawData.getPictBlobs(["./pict/A.pdf", "./pict/B.pdf", "./pict/C.jpg", "./pict/B.pdf"], p => progress.push(p));

            assert.deepStrictEqual([...blobs.entries()].map(([src, b]) => [src, decode(b?.buf)]), [
                ["./pict/A.pdf", "%PDF-A"],
                ["./pict/B.pdf", "%PDF-B"],
                ["./pict/C.jpg", "JPEG-C"],
            ]);
            assert.deepStrictEqual(requests.slice(1).map(r => r.searchParams.get("src")).sort(), ["./pict/A.pdf", "./pict/B.pdf", "./pict/C.jpg"]);
            assert.deepStrictEqual(progress.map(p => p.method === "each" && [p.current, p.length]), [[0, 3], [1, 3], [2, 3], [3, 3]]);
        });
    });

    it("Downloads all attached files at once when most of them are needed", async () => {
        await withStubbedFetch(async requests => {
            const lawData = await fetchLawData("360M50001000025");
            const progress: PictDownloadProgress[] = [];
            const blobs = await lawData.getPictBlobs(["./pict/A.pdf", "./pict/B.pdf", "./pict/C.jpg", "./pict/D.png"], p => progress.push(p));

            assert.deepStrictEqual([...blobs.entries()].map(([src, b]) => [src, decode(b?.buf), b?.type]), [
                ["./pict/A.pdf", "%PDF-A", "application/pdf"],
                ["./pict/B.pdf", "%PDF-B", "application/pdf"],
                ["./pict/C.jpg", "JPEG-C", "image/jpeg"],
                ["./pict/D.png", "PNG-D", "image/png"],
            ]);
            assert.strictEqual(requests.length, 2);
            assert.strictEqual(requests[1].pathname, `/api/2/attachment/${lawRevisionID}`);
            assert.isFalse(requests[1].searchParams.has("src"));
            const lastReceiving = progress.filter(p => p.method === "bulk" && p.stage === "receiving").at(-1);
            assert.deepStrictEqual(lastReceiving, { method: "bulk", stage: "receiving", receivedBytes: zipAll().byteLength, totalBytes: zipAll().byteLength });
            const stages = progress.map(p => p.method === "bulk" && p.stage).filter((stage, i, arr) => stage !== arr[i - 1]);
            assert.deepStrictEqual(stages, ["waitingResponse", "receiving", "extracting"]);

            await lawData.getPictBlob("./pict/D.png");
            assert.strictEqual(requests.length, 2, "After the bulk download, no more requests are needed.");
        });
    });

    it("Uses the attached files included in the law data without further requests", async () => {
        await withStubbedFetch(async requests => {
            const lawData = await fetchLawData("360M50001000025", { includeAttachedFileContent: true });
            const blobs = await lawData.getPictBlobs(["./pict/A.pdf"]);
            assert.strictEqual(decode(blobs.get("./pict/A.pdf")?.buf), "%PDF-A");
            assert.strictEqual(requests.length, 1);
        });
    });

    it("Decides whether to fetch all attached files at once", () => {
        const cases: [description: string, notYetFetched: number, total: number, expected: boolean][] = [
            ["電気通信事業法施行規則 (157 files), the whole law", 155, 157, true],
            ["電気通信事業法施行規則, 10 files left after viewing: fetching each is faster and lighter", 10, 157, false],
            ["電気通信事業法施行規則, 20 files: at most 20 requests", 20, 157, false],
            ["電気通信事業法施行規則, 21 files: more than 20 requests", 21, 157, true],
            ["第二種指定電気通信設備接続会計規則 (6 files), the whole law: more than 80%", 6, 6, true],
            ["第二種指定電気通信設備接続会計規則, 4 of 6 files: not more than 80%", 4, 6, false],
            ["A law with 200 files, 21 files: the Zip is still moderate", 21, 200, true],
            ["外国の国旗等を定める省令 (4,612 JPEGs, about 140 MB), 21 files: the Zip is too large", 21, 4612, false],
            ["外国の国旗等を定める省令, 2,000 files: not more than 80%, so each file is fetched (known limitation)", 2000, 4612, false],
            ["外国の国旗等を定める省令, the whole law", 4612, 4612, true],
        ];
        for (const [description, notYetFetched, total, expected] of cases) {
            assert.strictEqual(shouldFetchAllAtOnce(notYetFetched, total), expected, description);
        }
    });
});
